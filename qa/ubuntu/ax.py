import argparse, re, subprocess, sys, time
import pyatspi

def walk(node,depth=0):
    if depth > 50: return
    yield node
    try:
        for child in node:
            if child is not None: yield from walk(child,depth+1)
    except (LookupError,RuntimeError): return

def value(node):
    try:
        i=node.queryText()
        return i.getText(0,min(i.characterCount,300)).replace('\n','\\n')
    except (NotImplementedError,RuntimeError): return ''

def candidates(pattern, role):
    desktop=pyatspi.Registry.getDesktop(0)
    for node in walk(desktop):
        try:
            r=node.getRoleName()
            n=node.name or ''
            if role and not re.search(role,r,re.I): continue
            if re.search(pattern,n,re.I): yield node
        except (LookupError,RuntimeError): continue

p=argparse.ArgumentParser()
p.add_argument('action',choices=['list','wait','click','fill','append','text','contains','close','choose','absent','enabled','names'])
p.add_argument('pattern',nargs='?',default='.')
p.add_argument('value',nargs='?',default='')
p.add_argument('--role',default='')
p.add_argument('--secs',type=int,default=25)
p.add_argument('--index',type=int,default=0)
a=p.parse_args()
deadline=time.monotonic()+a.secs
while True:
    found=list(candidates(a.pattern,a.role))
    if a.action=='names':
        for node in found: print(node.name)
        break
    if a.action in ('click','enabled'):
        # WebKitGTK can expose an HTML anchor as a named form rather than a link.
        # Its form wrapper may not carry STATE_ENABLED. Still require a real
        # accessible action or on-screen click target; button states stay strict.
        found=[n for n in found if n.getState().contains(pyatspi.STATE_ENABLED)
               or (a.action == 'click' and n.getRoleName() == 'form')]
    if a.action=='list':
        for node in found:
            print(node.getRoleName(),repr(node.name),repr(value(node)))
        break
    if a.action == 'absent':
        if found: raise SystemExit(f'Unexpected accessibility element: {a.pattern}')
        break
    if len(found)>a.index:
        n=found[a.index]
        if a.action == 'enabled':
            if n.getState().contains(pyatspi.STATE_ENABLED):
                print(n.name); break
        if a.action == 'choose':
            # Use the real native select keyboard interaction, not DOM injection.
            n.queryComponent().grabFocus()
            keys = ['Home', 'Down'] if a.value == 'supported' else ['End']
            subprocess.run(['xdotool', 'key', *keys, 'Tab'], check=True)
            break
        if a.action=='text':
            q=n.queryText()
            print(q.getText(0,q.characterCount))
            break
        if a.action=='contains':
            body=[]
            for child in walk(n):
                try:
                    t=child.queryText()
                    body.append(t.getText(0,min(t.characterCount,20000)))
                except (NotImplementedError, RuntimeError): pass
                body.append(child.name or '')
            if any(a.value in item for item in body):
                print('Expected visible text found:',a.value)
                break
        if a.action=='wait': print(n.getRoleName(),n.name); break
        if a.action=='close':
            n.queryComponent().grabFocus()
            subprocess.run(['xdotool','key','Alt+F4'],check=True); break
        if a.action=='click':
            try:
                actions=n.queryAction()
                matching=[i for i in range(actions.nActions) if actions.getName(i) in ('click','press','activate','jump')]
                if matching and actions.doAction(matching[0]): break
            except (NotImplementedError,RuntimeError): pass
            c=n.queryComponent()
            if n.getRoleName() == 'form' and n.getState().contains(pyatspi.STATE_FOCUSABLE) and c.grabFocus():
                subprocess.run(['xdotool','key','Return'],check=True); break
            rect=c.getExtents(pyatspi.DESKTOP_COORDS)
            if rect.width>0 and rect.height>0:
                subprocess.run(['xdotool','mousemove',str(rect.x+rect.width//2),str(rect.y+rect.height//2),'click','1'],check=True); break
        if a.action in ('fill','append'):
            n.queryComponent().grabFocus()
            if a.action=='append':
                subprocess.run(['xdotool','key','ctrl+End','Return'],check=True)
            else:
                subprocess.run(['xdotool','key','ctrl+a'],check=True)
            # xdotool type silently discards newline characters on this GTK/WebKit
            # text control. Enter each line with actual keyboard Return events.
            for index, line in enumerate(a.value.split('\n')):
                if index:
                    subprocess.run(['xdotool','key','Return'],check=True)
                if line:
                    subprocess.run(['xdotool','type','--clearmodifiers','--',line],check=True)
            break
    if time.monotonic()>=deadline:
        raise SystemExit(f'No usable accessibility element: {a.action} {a.pattern} ({a.role})')
    time.sleep(.5)
