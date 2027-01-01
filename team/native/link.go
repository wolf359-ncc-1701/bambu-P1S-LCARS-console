package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/netip"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"tailscale.com/ipn/ipnstate"
	"tailscale.com/tsnet"
)

const teamTag = "tag:lcars-team"

type config struct {
	Address string `json:"address"`
	NodeID  string `json:"node"`
	Auth    string `json:"auth"`
	Key     string `json:"key"`
}
type station struct {
	server    *tsnet.Server
	addr      netip.Addr
	peerID    string
	key       []byte
	lock      sync.Mutex
	announced time.Time
	started   time.Time
}

func prepare(dir string, data []byte, temporary bool) (*station, error) {
	var cfg config
	if json.Unmarshal(data, &cfg) != nil {
		return nil, errors.New("config")
	}
	a, e := netip.ParseAddr(cfg.Address)
	key, err := base64.StdEncoding.DecodeString(cfg.Key)
	if e != nil || !netip.MustParsePrefix("100.64.0.0/10").Contains(a) || err != nil || len(key) != 32 ||
		!strings.HasPrefix(cfg.Auth, "tskey-auth-") || len(cfg.Auth) < 32 || len(cfg.NodeID) < 6 {
		return nil, errors.New("provision")
	}
	if err = os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	path := filepath.Join(dir, "station-id")
	name, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		id := make([]byte, 5)
		if _, err = rand.Read(id); err != nil {
			return nil, err
		}
		name = []byte(hex.EncodeToString(id))
		if err = os.WriteFile(path, name, 0600); err != nil {
			return nil, err
		}
	} else if err != nil {
		return nil, err
	}
	if _, err = hex.DecodeString(string(name)); len(name) != 10 || err != nil {
		return nil, errors.New("name")
	}
	os.Setenv("TS_NO_LOGS_NO_SUPPORT", "true")
	log.SetOutput(io.Discard)
	quiet := func(string, ...any) {}
	srv := &tsnet.Server{
		Dir: dir, Hostname: "lcars-team-" + string(name), AuthKey: cfg.Auth, Logf: quiet, UserLogf: quiet,
		Ephemeral: temporary,
	}
	return &station{server: srv, addr: a, peerID: cfg.NodeID, key: key, started: time.Now()}, nil
}

func (s *station) check(st *ipnstate.Status) string {
	if st == nil || st.Self == nil {
		return "joining"
	}
	if st.BackendState == "NeedsMachineAuth" {
		return "approval"
	}
	if st.BackendState == "NeedsLogin" && time.Since(s.started) > 35*time.Second {
		return "auth"
	}
	if st.BackendState != "Running" {
		return "joining"
	}
	if st.Self.Tags == nil || st.Self.Tags.Len() != 1 || st.Self.Tags.At(0) != teamTag {
		return "policy"
	}
	for _, p := range st.Peer {
		if p == nil || string(p.ID) != s.peerID {
			continue
		}
		for _, addr := range p.TailscaleIPs {
			if addr == s.addr {
				return ""
			}
		}
	}
	return "peer"
}

func (s *station) verify(ctx context.Context) string {
	s.lock.Lock()
	defer s.lock.Unlock()
	if time.Since(s.announced) < 3*time.Second {
		return ""
	}
	lc, err := s.server.LocalClient()
	if err != nil {
		return "network"
	}
	st, err := lc.Status(ctx)
	if err != nil {
		return "joining"
	}
	if failure := s.check(st); failure != "" {
		return failure
	}
	s.announced = time.Now()
	return ""
}

func failure(code string) []byte {
	return []byte(fmt.Sprintf(`{"ok":false,"error":"%s"}`, code))
}
func (s *station) request(raw []byte) []byte {
	var in struct {
		Call string `json:"call"`
	}
	if len(raw) > 768 || json.Unmarshal(raw, &in) != nil {
		return failure("invalid")
	}
	switch in.Call {
	case "frame", "still", "state", "send", "prepare":
	default:
		return failure("invalid")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	if code := s.verify(ctx); code != "" {
		return failure(code)
	}
	// There is no application proxy, localhost listener or caller-selected host.
	c, err := s.server.Dial(ctx, "tcp4", netip.AddrPortFrom(s.addr, 8894).String())
	if err != nil {
		return failure("unreachable")
	}
	defer c.Close()
	timeout := 8 * time.Second
	if in.Call == "frame" {
		timeout = 14 * time.Second
	}
	if in.Call == "still" {
		timeout = 42 * time.Second
	}
	c.SetDeadline(time.Now().Add(timeout))
	b, err := exchange(c, s.key, raw)
	if err != nil {
		if in.Call == "send" {
			return failure("unconfirmed")
		}
		return failure("unreachable")
	}
	if (in.Call == "frame" || in.Call == "still") && len(b) > 4 && b[0] == 255 && b[1] == 216 {
		return b
	}
	if len(b) > 16384 || !json.Valid(b) {
		return failure("invalid")
	}
	return b
}
func main() {}
