package main

import (
	"net/netip"
	"testing"
	"time"

	"tailscale.com/ipn/ipnstate"
	"tailscale.com/types/key"
	"tailscale.com/types/views"
)

func TestIdentityScope(t *testing.T) {
	a := netip.MustParseAddr("100.100.100.77")
	s := &station{addr: a, peerID: "testG7", started: time.Now()}
	tags := views.SliceOf([]string{teamTag})
	host := &ipnstate.PeerStatus{ID: "testG7", TailscaleIPs: []netip.Addr{a}}
	st := &ipnstate.Status{BackendState: "Running", Self: &ipnstate.PeerStatus{Tags: &tags},
		Peer: map[key.NodePublic]*ipnstate.PeerStatus{key.NewNode().Public(): host}}
	if out := s.check(st); out != "" {
		t.Fatalf("expected matched node: %v", out)
	}
	host.ID = "another"
	if s.check(st) != "peer" {
		t.Fatal("stale or reassigned G7 address")
	}
	host.ID = "testG7"
	host.TailscaleIPs = []netip.Addr{netip.MustParseAddr("100.100.100.78")}
	if s.check(st) != "peer" {
		t.Fatal("wrong address")
	}
	host.TailscaleIPs = []netip.Addr{a}
	for _, claims := range [][]string{{}, {"tag:another"}, {teamTag, "tag:admin"}} {
		v := views.SliceOf(claims)
		st.Self.Tags = &v
		if s.check(st) != "policy" {
			t.Fatalf("claims: %v", claims)
		}
	}
}
func TestNoGenericBridge(t *testing.T) {
	s := &station{}
	for _, body := range []string{`{"call":"ssh"}`, `{"call":"http"}`, `{"call":"pair"}`, `{"call":"control"}`, `{"call":"gcode"}`, "malformed"} {
		if string(s.request([]byte(body))) != string(failure("invalid")) {
			t.Fatal(body)
		}
	}
}
func TestProvisioningRequired(t *testing.T) {
	for _, v := range []string{`{}`, `{"address":"127.0.0.1","key":"bad"}`, `{"address":"192.168.1.1","auth":"test"}`} {
		if _, err := prepare(t.TempDir(), []byte(v), false); err == nil {
			t.Fatal("unexpected configuration")
		}
	}
}
