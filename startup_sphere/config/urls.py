from django.contrib import admin
from django.urls import path, include
from core.views import media, health

urlpatterns = [
    path('media/<path:name>', media, name='media'),
    path('health/', health, name='health'),
    path('admin/', admin.site.urls),
    path('', include('core.urls')),
    path('accounts/', include('accounts.urls')),
    path('dashboard/', include('dashboard.urls')),
    path('incubator/', include('incubator.urls')),
]
