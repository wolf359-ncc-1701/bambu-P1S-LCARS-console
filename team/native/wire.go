package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/binary"
	"errors"
	"io"
)

// Counterpart of ChamberWire in the existing G7 Android apps. The server
// challenge and request nonce bind both halves of each single-use socket.
func exchange(rw io.ReadWriter, key, request []byte) ([]byte, error) {
	if len(key) != 32 || len(request) < 2 || len(request) > 768 {
		return nil, errors.New("size")
	}
	b, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	a, err := cipher.NewGCM(b)
	if err != nil {
		return nil, err
	}
	challenge := make([]byte, 16)
	if _, err = io.ReadFull(rw, challenge); err != nil {
		return nil, err
	}
	nonce := make([]byte, a.NonceSize())
	if _, err = rand.Read(nonce); err != nil {
		return nil, err
	}
	sealed := a.Seal(nil, nonce, request, append([]byte("LCARS-G7/1/request"), challenge...))
	var out bytes.Buffer
	binary.Write(&out, binary.BigEndian, uint32(len(nonce)+len(sealed)))
	out.Write(nonce)
	out.Write(sealed)
	if _, err = out.WriteTo(rw); err != nil {
		return nil, err
	}
	var n uint32
	if err = binary.Read(rw, binary.BigEndian, &n); err != nil {
		return nil, err
	}
	if n < uint32(a.NonceSize()+a.Overhead()) || n > 2<<20 {
		return nil, errors.New("length")
	}
	reply := make([]byte, n)
	if _, err = io.ReadFull(rw, reply); err != nil {
		return nil, err
	}
	aad := append(append([]byte("LCARS-G7/1/reply"), challenge...), nonce...)
	return a.Open(nil, reply[:a.NonceSize()], reply[a.NonceSize():], aad)
}
