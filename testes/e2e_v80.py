"""V80: smoke test real Chromium of two isolated browsers, lobby, cards privacy and restart.
Node server local only, temp persistent storage; original user rooms never touched.
"""
import os, subprocess, tempfile, time, urllib.request, json, signal, socket
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0)); PORT=sock.getsockname()[1]
BASE=f'http://127.0.0.1:{PORT}'
def spawn(db):
    env=dict(os.environ, PORT=str(PORT), HOST='127.0.0.1', BRMATCHED_DATA_FILE=str(db))
    proc=subprocess.Popen(['node','server/index.js'],cwd=ROOT,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
    for _ in range(80):
        if proc.poll() is not None: raise AssertionError('Node.js failed to launch: '+proc.stderr.read().decode()[-500:])
        try:
            with urllib.request.urlopen(BASE+'/api/health',timeout=.3) as r:
                return proc,json.loads(r.read())
        except Exception:time.sleep(.1)
    proc.terminate();raise AssertionError('No health response')
def stop(proc):
    proc.terminate()
    try:proc.wait(timeout=5)
    except subprocess.TimeoutExpired:proc.kill();proc.wait()
with tempfile.TemporaryDirectory(prefix='brmatched_v80_') as tmp:
 db=Path(tmp)/'rooms.json';proc,health=spawn(db)
 assert health['ok'],health
 with sync_playwright() as play:
    b=play.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
    context1=b.new_context();context2=b.new_context()
    a=context1.new_page();c=context2.new_page()
    errors=[]
    a.on('pageerror',lambda e:errors.append('p1: '+str(e)))
    c.on('pageerror',lambda e:errors.append('p2: '+str(e)))
    try:
        a.goto(BASE+'/online.html');c.goto(BASE+'/online.html')
        a.locator('#create').click()
        a.locator('#lobby').wait_for(state='visible',timeout=5000)
        code=a.locator('#room').inner_text()
        assert len(code)==10,code
        c.locator('#room-code').fill(code)
        c.locator('#join').click()
        c.locator('#lobby').wait_for(state='visible',timeout=5000)
        a.locator('#hero').select_option('medusa')
        c.locator('#hero').select_option('alice')
        a.locator('#ready').click();c.locator('#ready').click()
        a.locator('#start').wait_for(state='visible',timeout=5000)
        a.locator('#start').click()
        a.locator('#match').wait_for(state='visible',timeout=5000)
        c.locator('#match').wait_for(state='visible',timeout=5000)
        assert a.locator('#phase').inner_text()=='SETUP'
        assert c.locator('#phase').inner_text()=='SETUP'
        s1=a.evaluate("async () => {const s=JSON.parse(sessionStorage.getItem('brmatched.v69.session'));const r=await fetch('/api/rooms/'+s.roomId,{headers:{Authorization:'Bearer '+s.token}});return (await r.json()).state.match;}")
        s2=c.evaluate("async () => {const s=JSON.parse(sessionStorage.getItem('brmatched.v69.session'));const r=await fetch('/api/rooms/'+s.roomId,{headers:{Authorization:'Bearer '+s.token}});return (await r.json()).state.match;}")
        assert s1['yourSeat']==1 and s2['yourSeat']==2
        assert s1['hand'] and s2['hand']
        assert not set(card['id'] for card in s1['hand']) & set(card['id'] for card in s2['hand'])
        assert 'hand' not in s1['players'][1] and 'hand' not in s2['players'][0]
        hand1=[x['id'] for x in s1['hand']]
        revBefore=a.evaluate("() => JSON.parse(sessionStorage.getItem('brmatched.v69.session')).roomId")
        stop(proc)
        proc,health2=spawn(db)
        a.reload();c.reload()
        a.locator('#match').wait_for(state='visible',timeout=6000)
        c.locator('#match').wait_for(state='visible',timeout=6000)
        resumed=a.evaluate("async () => {const s=JSON.parse(sessionStorage.getItem('brmatched.v69.session'));const r=await fetch('/api/rooms/'+s.roomId,{headers:{Authorization:'Bearer '+s.token}});return (await r.json()).state.match;}")
        assert [x['id'] for x in resumed['hand']]==hand1
        assert not errors,errors
        print('V80 Chromium: 2 navegadores isolados, lobby, seleção, início, mãos privadas e reconexão após reinício: OK')
    finally:
        b.close()
 stop(proc)
