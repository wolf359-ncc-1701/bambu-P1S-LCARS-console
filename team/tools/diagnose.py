"""Read one redacted status via each team route. No ADB, publisher or printer account."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from time import monotonic
import base64
import ipaddress
import json
import re
import secrets
import socket
import struct
import sys
import ssl
import websocket
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def config():
    folder = Path.home() / '.lcars-camera' / 'team'
    gateway = json.loads((folder / 'gateway.json').read_bytes())
    team = json.loads((folder / 'cloud.json').read_bytes())
    deployment = json.loads((folder.parent / 'deployment.json').read_bytes())
    ip = ipaddress.ip_address(gateway['listen'])
    token = team['TEAM_TOKEN']
    origin = team['origin']
    if ip not in ipaddress.ip_network('100.64.0.0/10'):
        raise ValueError('address')
    if (not re.fullmatch(r'https://lcars-camera-[0-9a-f]{12}\.[a-z0-9][a-z0-9-]{0,62}\.workers\.dev', origin)
            or origin != deployment['origin'] or not re.fullmatch('[0-9a-f]{64}', token)):
        raise ValueError('scope')
    key = base64.b64decode(gateway['key'], validate=True)
    if len(key) != 32:
        raise ValueError('length')
    return str(ip), origin, token, key


def state_request(key, question):
    if len(question) != 16:
        raise ValueError('challenge')
    nonce = secrets.token_bytes(12)
    message = json.dumps(dict(call='state', station=secrets.token_hex(5)), separators=(',', ':')).encode()
    request = nonce + AESGCM(key).encrypt(nonce, message, b'LCARS-G7/1/request' + question)

    def response(box):
        if not 28 <= len(box) <= 16384:
            raise ValueError('reply')
        raw = AESGCM(key).decrypt(box[:12], box[12:], b'LCARS-G7/1/reply' + question + nonce)
        state = json.loads(raw)
        if state.get('error') in ('offline', 'busy'):
            return '已连到 G7，控制台离线或忙碌'
        if (state.get('ok') is not True or state.get('version') != 1
                or not isinstance(state.get('chamber'), dict)
                or not re.fullmatch(r'[0-9a-f]{32}', state.get('revision', ''))):
            raise ValueError('response')
        return '已认证，收到最新状态'
    return request, response


def direct(ip, _url, _token, key):
    with socket.create_connection((ip, 8894), timeout=5) as channel:
        channel.settimeout(7)

        def take(n):
            data = bytearray()
            while len(data) < n:
                part = channel.recv(n - len(data))
                if not part:
                    raise EOFError()
                data += part
            return bytes(data)
        request, read = state_request(key, take(16))
        channel.sendall(struct.pack('>I', len(request)) + request)
        size, = struct.unpack('>I', take(4))
        if not 28 <= size <= 16384:
            raise ValueError('size')
        return read(take(size))


def cloud(_ip, origin, token, key):
    options = {}
    try:
        with socket.create_connection(('127.0.0.1', 7897), timeout=0.6):
            options = dict(http_proxy_host='127.0.0.1', http_proxy_port=7897)
    except OSError:
        pass
    ws = websocket.create_connection('wss://' + origin[8:] + '/v1/team', timeout=9, redirect_limit=0,
                                     suppress_origin=True, header=['Authorization: Bearer ' + token], **options)
    try:
        if ws.getstatus() != 101:
            raise ValueError('upgrade')
        ident = secrets.token_bytes(16)

        def exchange(op, payload):
            header = bytes([op]) + ident
            ws.send_binary(header + payload)
            packet = ws.recv()
            if not isinstance(packet, bytes) or not packet.startswith(header):
                raise EOFError()
            return packet[17:]
        request, read = state_request(key, exchange(17, b''))
        return read(exchange(18, request))
    finally:
        ws.close(timeout=1)


def probe(method, cfg):
    start = monotonic()
    for attempt in range(2 if method is cloud else 1):
        try:
            outcome = method(*cfg)
            return outcome + '（耗时 ' + str(round(monotonic()-start, 1)) + ' 秒）'
        except websocket.WebSocketBadStatusException as exc:
            return {401:'队内中继凭据已失效', 403:'请求未通过访问规则',
                    429:'中继连接已满，稍后再试', 503:'G7 暂未接入队内中继，或管理员已暂停公网入口'
                    }.get(exc.status_code, '中继暂时不可用')
        except (socket.timeout, TimeoutError, websocket.WebSocketTimeoutException):
            outcome = '连接超时'
        except (ssl.SSLError, OSError):
            outcome = '网络或 TLS 连接失败'
        except Exception:
            outcome = '未收到有效的 G7 回复'
    return outcome


def main():
    try:
        cfg = config()
    except Exception:
        print('请检查本机的队内配置和中继地址。')
        return 1
    print('只读检查，不会启动摄像头或改变打印和恒温。', flush=True)
    with ThreadPoolExecutor(max_workers=2) as pool:
        channels = [('Tailscale', pool.submit(probe, direct, cfg)), ('公网中继', pool.submit(probe, cloud, cfg))]
        for name, result in channels:
            print(name + '  ' + result.result(), flush=True)
    print('结果只反映此电脑到 G7 的当前连接。')
    return 0


if __name__ == '__main__':
    sys.exit(main())
