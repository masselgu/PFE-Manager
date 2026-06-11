#!/usr/bin/env python
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')
import django; django.setup()

from rest_framework.authtoken.models import Token
from django.contrib.auth.models import User
import urllib.request, json

u = User.objects.get(email='asselguiamin94@gmail.com')
token, _ = Token.objects.get_or_create(user=u)

req = urllib.request.Request(
    'http://127.0.0.1:8000/api/topics/',
    headers={'Authorization': f'Token {token.key}'}
)
try:
    resp = urllib.request.urlopen(req, timeout=5)
    topics = json.loads(resp.read())
    print(f'API OK: {len(topics)} topics returned')
    for t in topics[:8]:
        print(f'  [{t["status"]}] {t["title"]} | {t["filiere"]}')
except Exception as e:
    print(f'ERROR: {e}')
