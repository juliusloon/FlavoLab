import subprocess,os
for route in ['R1','R2','R3']:
 env=os.environ.copy();env.update(ROUTES=route,LAB_URL='http://127.0.0.1:5176/',RESUME='1',RESUME_FILE='/tmp/lab-state-'+route+'.json')
 f=open('/tmp/lab-native-refinement-'+route+'.log','w')
 p=subprocess.Popen(['node','tests/browser-refinement.mjs'],env=env,stdout=f,stderr=subprocess.STDOUT,stdin=subprocess.DEVNULL,start_new_session=True)
 print(route,p.pid)
