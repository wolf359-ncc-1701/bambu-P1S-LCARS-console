package main

/*
#include <stdlib.h>
*/
import "C"

import (
	"context"
	"encoding/json"
	"io"
	"log"
	"net"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"tailscale.com/net/netmon"
	"time"
	"unsafe"
)

var active atomic.Pointer[station]
var boot sync.Once
var links atomic.Value
var networkKey atomic.Value

type iface struct {
	Name  string
	Index int
	MTU   int
	Loop  bool
	Addrs []string
}

func interfaces() ([]netmon.Interface, error) {
	list, _ := links.Load().([]netmon.Interface)
	return append([]netmon.Interface(nil), list...), nil
}

//export LCARSNetwork
func LCARSNetwork(raw *C.char) {
	var update struct {
		Default    string
		ID         string
		Interfaces []iface
	}
	if json.Unmarshal([]byte(C.GoString(raw)), &update) != nil {
		return
	}
	list := make([]netmon.Interface, 0, len(update.Interfaces))
	for _, it := range update.Interfaces {
		if it.Name == "" || it.Index < 1 {
			continue
		}
		flags := net.FlagUp | net.FlagRunning | net.FlagMulticast
		if it.Loop {
			flags |= net.FlagLoopback
		}
		item := netmon.Interface{Interface: &net.Interface{Index: it.Index, MTU: it.MTU, Name: it.Name, Flags: flags}, AltAddrs: []net.Addr{}}
		for _, v := range it.Addrs {
			ip, block, err := net.ParseCIDR(v)
			if err != nil || ip.IsUnspecified() {
				continue
			}
			block.IP = ip
			item.AltAddrs = append(item.AltAddrs, block)
		}
		if len(item.AltAddrs) > 0 {
			list = append(list, item)
		}
	}
	links.Store(list)
	netmon.UpdateLastKnownDefaultRouteInterface(update.Default)
	old, _ := networkKey.Swap(update.ID).(string)
	if station := active.Load(); station != nil && old != update.ID && update.ID != "" {
		go func() {
			if c, err := station.server.LocalClient(); err == nil {
				ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
				defer cancel()
				c.DebugAction(ctx, "rebind")
			}
		}()
	}
}

//export LCARSStart
func LCARSStart(path, config *C.char) C.int {
	boot.Do(func() {
		dir := C.GoString(path)
		if !strings.HasPrefix(dir, "/") {
			return
		}
		os.Setenv("HOME", dir)
		os.Setenv("TMPDIR", dir)
		log.SetOutput(io.Discard)
		netmon.RegisterInterfaceGetter(interfaces)
		s, err := prepare(dir, []byte(C.GoString(config)), false)
		if err == nil && s.server.Start() == nil {
			active.Store(s)
		}
	})
	if active.Load() == nil {
		return 0
	}
	return 1
}

//export LCARSQuery
func LCARSQuery(raw *C.char, n *C.int) unsafe.Pointer {
	out := failure("joining")
	if s := active.Load(); s != nil {
		out = s.request([]byte(C.GoString(raw)))
	}
	*n = C.int(len(out))
	return C.CBytes(out)
}
