#!/usr/bin/env python
"""Test the topic import endpoint and verify Youssef sees Génie Civil topics."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')
import django; django.setup()

from rest_framework.authtoken.models import Token
from django.contrib.auth.models import User
import urllib.request, json

# ── Test admin import ──
print('=== Testing POST /api/topics/import/ ===')
u = User.objects.get(email='asselguiamin94@gmail.com')
token, _ = Token.objects.get_or_create(user=u)

payload = json.dumps([
    {'filiere': 'Génie Civil', 'title': 'Smart Bridge Monitoring', 'description': 'IoT sensors for structural health monitoring'},
    {'filiere': 'Génie Civil', 'title': 'Urban Water Management', 'description': 'AI-based water flow optimisation'},
]).encode()

req = urllib.request.Request(
    'http://127.0.0.1:8000/api/topics/import/',
    data=payload,
    headers={'Authorization': f'Token {token.key}', 'Content-Type': 'application/json'},
    method='POST'
)
resp = urllib.request.urlopen(req)
data = json.loads(resp.read())
print('Result:', data)

# ── Verify Youssef sees new topics ──
print('\n=== Youssef (Génie Civil) visible topics ===')
u2 = User.objects.get(first_name='Youssef Idrissi')
token2, _ = Token.objects.get_or_create(user=u2)
req2 = urllib.request.Request(
    'http://127.0.0.1:8000/api/topics/',
    headers={'Authorization': f'Token {token2.key}'}
)
topics = json.loads(urllib.request.urlopen(req2).read())
print(f'Youssef sees {len(topics)} topics:')
for t in topics:
    print(f'  [{t["status"]}] {t["title"]} | filiere={t["filiere"]}')

print('\nDone.')
