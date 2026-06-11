#!/usr/bin/env python
"""Quick syntax/import check for views.py."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')
import django; django.setup()

try:
    from api.views import TopicImportView, TopicViewSet
    print("OK: views.py imports cleanly")
    print("OK: TopicImportView found")
    print("OK: TopicViewSet found")
except Exception as e:
    print(f"ERROR: {e}")

try:
    from api.urls import urlpatterns
    print(f"OK: urls.py has {len(urlpatterns)} patterns")
    for p in urlpatterns:
        if hasattr(p, 'pattern'):
            print(f"  {p.pattern}")
except Exception as e:
    print(f"ERROR urls: {e}")
