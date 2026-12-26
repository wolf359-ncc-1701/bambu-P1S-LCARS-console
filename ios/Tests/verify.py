"""Check the downloaded workflow artifact on Windows or macOS without installing it."""
import hashlib, io, json, pathlib, plistlib, re, struct, sys, zipfile

def digest(b):
    return hashlib.sha256(b).hexdigest()

def device_binary(b):
    magic,arch,_,filetype,n,_,_,_=struct.unpack_from('<8I', b)
    assert (magic,arch,filetype)==(0xfeedfacf,0x0100000c,2)
    offset=32
    device=False
    for _ in range(n):
        kind,size=struct.unpack_from('<2I', b, offset)
        if kind==0x32:
            platform,minimum=struct.unpack_from('<2I',b,offset+8)
            assert platform==2 and minimum==0x100200, (platform,minimum)
            device=True
        # LC_CODE_SIGNATURE must not carry a distribution signature.
        if kind==0x1d:
            length,=struct.unpack_from('<I',b,offset+12)
            assert not length, 'not an unsigned app'
        assert size >= 8
        offset+=size
    assert device

def verify(src, dest):
    dest.mkdir(parents=True,exist_ok=True)
    data={}
    programs=[]
    with zipfile.ZipFile(src) as outer:
        assert not outer.testzip()
        sums={name:sha for sha,name in (row.split() for row in outer.read('SHA256SUMS.txt').decode().splitlines())}
        assert len(sums)==2
        for v in ['Full','Lite']:
            name='P1S-LCARS-1.0.3-'+v+'-unsigned.ipa'
            source=outer.read(name)
            assert digest(source)==sums[name]
            with zipfile.ZipFile(io.BytesIO(source)) as z:
                assert not z.testzip()
                paths=z.namelist()
                base='Payload/LCARS.app/'
                assert all(n.startswith(base) or n=='Payload/' for n in paths)
                assert not any(n.endswith(('.p12','.mobileprovision','Smoke.js','web.zip','.env','.jks','.map')) or '/_CodeSignature/' in n or '..' in pathlib.PurePosixPath(n).parts for n in paths)
                info=plistlib.loads(z.read(base+'Info.plist'))
                assert info['CFBundleShortVersionString']=='1.0.3'
                assert info['CFBundleIdentifier']=='com.wolf359.p1slcars'
                assert info['MinimumOSVersion']=='16.2'
                assert not info.get('NSAppTransportSecurity',{}).get('NSAllowsArbitraryLoads')
                assert info['CFBundleURLTypes'][0]['CFBundleURLSchemes']==['p1slcars']
                assert len(info['UIApplicationShortcutItems'])==4
                assert info['UIApplicationShortcutItems'][0]['UIApplicationShortcutItemTitle']=='仓温控制'
                assert info['CADisableMinimumFrameDurationOnPhone'] and info['NSLocalNetworkUsageDescription']
                assert len(z.read(base+'Assets.car'))>1000
                native=z.read(base+'LCARS')
                device_binary(native)
                assert b'LCARS-G7/1/request' in native and b'LCARS-G7/1/reply' in native
                assert all(marker not in native for marker in (b'-lcars-smoke', b'PeerFixture', b'loopback.invalid', b'TEST1234'))
                assert b'BGContinuedProcessingTask' in native and b'CCKeyDerivationPBKDF' in native
                assert info['NSCameraUsageDescription'] and z.read(base+'Web/sfx/keyok1.mp3')
                programs.append(digest(native))
                assert (b'cn.mqtt.bambulab.com' in native and b'us.mqtt.bambulab.com' in native)
                web=base+'Web/'
                index=z.read(web+'index.html').decode()
                assert 'Content-Security-Policy' in index
                assert all(web+link in paths for link in re.findall(r'(?:href|src)="/([^"]+)"',index))
                scripts=b''.join(z.read(path) for path in paths if path.startswith(web) and path.endswith('.js'))
                assert b'lcarsIOS' in scripts and b'api.bambulab.cn' in scripts and b'/v1/user-service/' in scripts
                assert b'PUBLISH_TOKEN' not in scripts and b'PUBLISH_TOKEN' not in native
                assert all(marker in scripts for marker in (b'g7Select', b'followJob', b'lcars_ios_print_v1'))
                assert z.read(web+'sfx/'+next(n.split('/')[-1] for n in paths if n.startswith(web+'sfx/') and n.endswith('.mp3')))
                data[v]={n[len(web):]:digest(z.read(n)) for n in paths if n.startswith(web) and not n.endswith('/')}
                if v=='Full':
                    ext=base+'PlugIns/LCARSWidgets.appex/'
                    props=plistlib.loads(z.read(ext+'Info.plist'))
                    assert info.get('NSSupportsLiveActivities')
                    assert info['UIBackgroundModes'] == ['processing']
                    assert info['CFBundleIdentifier']+'.tracking.active' in info['BGTaskSchedulerPermittedIdentifiers']
                    assert props['CFBundleIdentifier']==info['CFBundleIdentifier']+'.widgets'
                    assert props['CFBundleVersion']==info['CFBundleVersion']
                    assert props['CFBundleShortVersionString']==info['CFBundleShortVersionString']
                    assert props['NSExtension']['NSExtensionPointIdentifier']=='com.apple.widgetkit-extension'
                    device_binary(z.read(ext+'LCARSWidgets'))
                    assert any(n.startswith(ext+'Metadata.appintents/') for n in paths)
                else:
                    assert not info.get('NSSupportsLiveActivities')
                    assert 'BGTaskSchedulerPermittedIdentifiers' not in info and 'UIBackgroundModes' not in info
                    assert not any(n.startswith(base+'PlugIns/') for n in paths)
                print(v,info['CFBundleVersion'],len(data[v]),json.loads(z.read(web+'version.json'))['version'],len(source),digest(source))
            (dest/name).write_bytes(source)
        assert programs[0]==programs[1] and data['Full']==data['Lite']
        (dest/'IPA-SHA256SUMS.txt').write_bytes(outer.read('SHA256SUMS.txt'))
    print('PASS iOS arm64 binaries, unsigned, resources, URL scheme, full extension, lite separation')

if __name__=='__main__':
    verify(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]))
