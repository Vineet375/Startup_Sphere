from django.shortcuts import render

def landing(request):
    return render(request, 'core/landing.html', {'journeys': [
        ('Founders', 'Plan milestones and share a pitch with investors.', 'rocket-takeoff', 'incubator:startup_directory'),
        ('Mentors', 'Connect with founders and guide their next decision.', 'compass', 'incubator:collaboration_directory'),
        ('Investors', 'Meet startups and explore funding opportunities.', 'graph-up-arrow', 'incubator:investor_directory'),
        ('Talent', 'Discover open roles and track your applications.', 'people', 'incubator:job_directory'),
    ]})

from django.contrib.auth.decorators import login_required
from django.http import FileResponse, Http404, JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_safe
from django.db import connection


@require_safe
def health(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
    return JsonResponse({"status": "ok"})


@login_required
@never_cache
@require_safe
def media(request, name):
    from incubator.access import visible_startups
    from incubator.models import Document, JobApplication, Startup
    from .models import User
    from django.core.files.storage import default_storage
    from pathlib import PurePosixPath

    user = request.user
    kind = name.partition('/')[0]
    if kind == 'startup_documents':
        allowed = Document.objects.filter(file=name, startup__in=visible_startups(user)).exists()
        if user.role == 'investor':
            allowed |= Document.objects.filter(file=name, category='pitch_deck', share_with_investors=True,
                startup__funding_rounds__status='open').exists()
    elif kind == 'resumes':
        records = JobApplication.objects.filter(resume=name)
        allowed = (records.exists() if user.role == 'admin' else
                   records.filter(applicant=user).exists() or records.filter(job__startup__founder=user).exists())
    elif kind == 'startup_logos':
        allowed = Startup.objects.filter(logo=name).exists()
    elif kind == 'avatars':
        allowed = User.objects.filter(avatar=name).exists()
    else:
        allowed = False
    if not allowed or '..' in PurePosixPath(name).parts or chr(92) in name:
        raise Http404
    try:
        stream = default_storage.open(name, 'rb')
    except FileNotFoundError:
        raise Http404
    private = kind in ('startup_documents', 'resumes')
    response = FileResponse(stream, as_attachment=private, filename=PurePosixPath(name).name)
    if private or response['Content-Type'] not in ('image/png', 'image/jpeg', 'image/webp', 'image/gif'):
        response['Content-Type'] = 'application/octet-stream'
    response['Content-Security-Policy'] = "default-src 'none'; sandbox"
    return response
