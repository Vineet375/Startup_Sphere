from django.shortcuts import render, redirect, get_object_or_404
from django.core.paginator import Paginator
from django.db import transaction
from django.contrib.auth.decorators import login_required
from django.contrib import messages
from accounts.forms import UserProfileForm
from incubator.access import get_active_startup
from django.utils import timezone
from core.models import User
from django.core.exceptions import PermissionDenied
from incubator.models import Startup, Idea, Event, EventParticipation, CollaborationRequest, Notification, Activity, Document, Evaluation
from incubator.models import InvestorProfile, FundingRound, FundingApplication, InvestorMeeting, JobPosting, JobApplication, Interview
from django.db.models import Sum, Q, Count

@login_required
def home(request):
    now = timezone.now()
    role = request.user.role
    
    if role == 'admin':
        context = {
            'total_users': User.objects.count(),
            'founders_count': User.objects.filter(role='founder').count(),
            'mentors_count': User.objects.filter(role='mentor').count(),
            'investors_count': User.objects.filter(role='investor').count(),
            'applicants_count': User.objects.filter(role='applicant').count(),
            'total_startups': Startup.objects.count(),
            'active_startups': Startup.objects.filter(incubation_status__in=['active', 'completed']).count(),
            'total_ideas': Idea.objects.count(),
            'pending_ideas': Idea.objects.filter(status='submitted').count(),
            'total_events': Event.objects.count(),
            'upcoming_events': Event.objects.filter(status='upcoming', start_datetime__gte=now).count(),
            'total_collabs': CollaborationRequest.objects.count(),
            'pending_collabs': CollaborationRequest.objects.filter(status='pending').count(),
            'total_evals': Evaluation.objects.count(),
            'total_docs': Document.objects.count(),
            
            # Batch 8 KPIs
            'total_rounds': FundingRound.objects.count(),
            'open_rounds': FundingRound.objects.filter(status='open').count(),
            'total_target': FundingRound.objects.aggregate(t=Sum('target_amount'))['t'] or 0,
            'total_raised': FundingRound.objects.aggregate(t=Sum('raised_amount'))['t'] or 0,
            'total_funding_apps': FundingApplication.objects.count(),
            'pending_funding_apps': FundingApplication.objects.filter(status='pending').count(),
            'total_meetings': InvestorMeeting.objects.count(),
            
            'total_jobs': JobPosting.objects.count(),
            'published_jobs': JobPosting.objects.filter(status='published').count(),
            'total_job_apps': JobApplication.objects.count(),
            'shortlisted_job_apps': JobApplication.objects.filter(status='shortlisted').count(),
            'total_interviews': Interview.objects.count(),
            
            'recent_activities': Activity.objects.select_related('startup','user').order_by('-created_at')[:10],
            'recent_startups': Startup.objects.all().order_by('-created_at')[:5]
        }
        return render(request, 'dashboard/admin_dashboard.html', context)
        
    elif role == 'mentor':
        mentored_startups = request.user.mentored_startups.select_related('founder').annotate(
            total_m=Count('milestones', distinct=True),
            done_m=Count('milestones', filter=Q(milestones__status='completed'), distinct=True),
            pending_ideas_count=Count('ideas', filter=Q(ideas__status__in=['submitted','under_review']), distinct=True)
        )
        from django.db.models import Case, When, IntegerField
        pending_ideas = Idea.objects.filter(
            startup__in=mentored_startups, 
            status__in=['submitted', 'under_review']
        ).annotate(
            priority=Case(
                When(status='submitted', then=1),
                When(status='under_review', then=2),
                output_field=IntegerField(),
            )
        ).order_by('priority', 'submitted_at')
        
        pending_reviews = pending_ideas.count()
        for s in mentored_startups:
            s.progress_percentage = int(100 * s.done_m / s.total_m) if s.total_m else 0
        context = {
            'mentored_startups': mentored_startups,
            'pending_reviews': pending_reviews,
            'pending_ideas': pending_ideas,
            'upcoming_events': Event.objects.filter(status='upcoming', start_datetime__gte=now).order_by('start_datetime')[:3],
            'my_events': EventParticipation.objects.filter(participant=request.user, status='registered', event__status='upcoming', event__start_datetime__gte=now).order_by('event__start_datetime')[:3],
            'pending_collabs': CollaborationRequest.objects.filter(recipient=request.user, status='pending').order_by('-created_at')[:3]
        }
        return render(request, 'dashboard/mentor_dashboard.html', context)

    elif role == 'investor':
        profile_exists = hasattr(request.user, 'investor_profile')
        open_rounds = FundingRound.objects.filter(status='open', opening_date__lte=timezone.localdate(), closing_date__gte=timezone.localdate()).select_related('startup').order_by('-created_at')[:5]
        my_apps = FundingApplication.objects.filter(investor=request.user).order_by('-created_at')[:5]
        upcoming_meetings = InvestorMeeting.objects.filter(funding_application__investor=request.user, status='scheduled', scheduled_at__gte=now).order_by('scheduled_at')[:5]
        
        context = {
            'profile_exists': profile_exists,
            'investment_count': request.user.funding_applications.count(),
            'meeting_count': InvestorMeeting.objects.filter(funding_application__investor=request.user, status='scheduled', scheduled_at__gte=now).count(),
            'open_rounds': open_rounds,
            'my_apps': my_apps,
            'upcoming_meetings': upcoming_meetings,
            'pending_collabs': CollaborationRequest.objects.filter(recipient=request.user, status='pending').order_by('-created_at')[:3]
        }
        return render(request, 'dashboard/investor_dashboard.html', context)

    elif role == 'applicant':
        my_apps = JobApplication.objects.filter(applicant=request.user).order_by('-applied_at')[:5]
        upcoming_interviews = Interview.objects.filter(application__applicant=request.user, status='scheduled', scheduled_at__gte=now).order_by('scheduled_at')[:5]
        
        context = {
            'application_count': request.user.job_applications.count(),
            'interview_count': Interview.objects.filter(application__applicant=request.user, status='scheduled', scheduled_at__gte=now).count(),
            'my_apps': my_apps,
            'upcoming_interviews': upcoming_interviews,
        }
        return render(request, 'dashboard/applicant_dashboard.html', context)

    else:
        # Founder or Team Member
        startup = get_active_startup(request.user, request.session)
        ideas_count = 0
        submitted_ideas = 0
        under_review_ideas = 0
        team_members = 0
        progress_percentage = 0
        total_milestones = 0
        completed_milestones = 0
        activities = []
        
        my_events = EventParticipation.objects.filter(participant=request.user, status='registered', event__status='upcoming', event__start_datetime__gte=now).order_by('event__start_datetime')[:3]
        upcoming_events = Event.objects.filter(status='upcoming', start_datetime__gte=now).order_by('start_datetime')[:3]
        
        pending_collabs = []
        sent_collabs = []
        
        # Funding & Hiring
        active_rounds = []
        pending_investor_apps = []
        upcoming_investor_meetings = []
        active_jobs = []
        pending_job_apps = []
        upcoming_interviews = []
        
        if startup:
            team_members = 1 + startup.team_members.filter(status='active').count()
            ideas_count = startup.ideas.count()
            submitted_ideas = startup.ideas.filter(status='submitted').count()
            under_review_ideas = startup.ideas.filter(status='under_review').count()
            total_milestones = startup.milestones.count()
            completed_milestones = startup.milestones.filter(status='completed').count()
            if total_milestones > 0:
                progress_percentage = int((completed_milestones / total_milestones) * 100)
            activities = startup.activities.all().order_by('-created_at')[:5]
            
            if request.user == startup.founder:
                pending_collabs = CollaborationRequest.objects.filter(recipient_startup=startup, status='pending').order_by('-created_at')[:3]
                sent_collabs = CollaborationRequest.objects.filter(requester_startup=startup, status='pending').order_by('-created_at')[:3]
                
                active_rounds = FundingRound.objects.filter(startup=startup, status='open')
                pending_investor_apps = FundingApplication.objects.filter(funding_round__startup=startup, status='pending')
                upcoming_investor_meetings = InvestorMeeting.objects.filter(funding_application__funding_round__startup=startup, status='scheduled', scheduled_at__gte=now)
                
                active_jobs = JobPosting.objects.filter(startup=startup, status='published')
                pending_job_apps = JobApplication.objects.filter(job__startup=startup, status__in=['submitted', 'reviewing'])
                upcoming_interviews = Interview.objects.filter(application__job__startup=startup, status='scheduled', scheduled_at__gte=now)

        context = {
            'startup': startup,
            'ideas_count': ideas_count,
            'submitted_ideas': submitted_ideas,
            'under_review_ideas': under_review_ideas,
            'team_members': team_members,
            'progress_percentage': progress_percentage,
            'total_milestones': total_milestones,
            'completed_milestones': completed_milestones,
            'activities': activities,
            'upcoming_events': upcoming_events,
            'my_events': my_events,
            'pending_collabs': pending_collabs,
            'sent_collabs': sent_collabs,
            
            'active_rounds': active_rounds,
            'pending_investor_apps': pending_investor_apps,
            'upcoming_investor_meetings': upcoming_investor_meetings,
            'active_jobs': active_jobs,
            'pending_job_apps': pending_job_apps,
            'upcoming_interviews': upcoming_interviews,
        }
        return render(request, 'dashboard/home.html', context)

@login_required
def profile_view(request):
    if request.method == 'POST':
        form = UserProfileForm(request.POST, request.FILES, instance=request.user)
        if form.is_valid():
            form.save()
            messages.success(request, 'Your profile has been updated successfully!')
            return redirect('dashboard:profile')
    else:
        form = UserProfileForm(instance=request.user)
    
    return render(request, 'dashboard/profile.html', {'form': form})

@login_required
def coming_soon_view(request, feature='feature'):
    feature_name = feature.replace('-', ' ').title()
    return render(request, 'dashboard/coming_soon.html', {'feature_name': feature_name, 'feature_slug': feature})

# ----------------- ADMIN VIEWS -----------------

@login_required
def admin_users(request):
    if request.user.role != 'admin':
        raise PermissionDenied
    users = User.objects.all().order_by('-date_joined')
    users = Paginator(users, 24).get_page(request.GET.get('page'))
    return render(request, 'dashboard/admin_users.html', {'users': users})

@login_required
def admin_startups(request):
    if request.user.role != 'admin':
        raise PermissionDenied
    mentors = User.objects.filter(role='mentor', is_active=True).order_by('username')
    if request.method == 'POST':
        key, mentor = request.POST.get('startup', ''), request.POST.get('mentor', '')
        if not key.isdecimal() or (mentor and not mentor.isdecimal()):
            raise PermissionDenied
        with transaction.atomic():
            startup = get_object_or_404(Startup.objects.select_for_update(), pk=key)
            startup.mentor = get_object_or_404(mentors, pk=mentor) if mentor else None
            startup.save(update_fields=['mentor', 'updated_at'])
        messages.success(request, f'Mentor assignment saved for {startup.name}.')
        return redirect(request.get_full_path())
    startups = Startup.objects.select_related('mentor', 'founder').order_by('-created_at')
    return render(request, 'dashboard/admin_startups.html', {
        'startups': Paginator(startups, 20).get_page(request.GET.get('page')), 'mentors': mentors})

@login_required
def admin_ideas(request):
    if request.user.role != 'admin':
        raise PermissionDenied
    ideas = Idea.objects.all().order_by('-created_at')
    ideas = Paginator(ideas.select_related('startup','creator'), 24).get_page(request.GET.get('page'))
    return render(request, 'dashboard/admin_ideas.html', {'ideas': ideas})

@login_required
def admin_events(request):
    if request.user.role != 'admin':
        raise PermissionDenied
    events = Event.objects.all().order_by('-start_datetime')
    events = Paginator(events.select_related('organizer'), 24).get_page(request.GET.get('page'))
    return render(request, 'dashboard/admin_events.html', {'events': events})

@login_required
def admin_collaborations(request):
    if request.user.role != 'admin':
        raise PermissionDenied
    collabs = CollaborationRequest.objects.all().order_by('-created_at')
    collabs = Paginator(collabs.select_related('requester','recipient'), 24).get_page(request.GET.get('page'))
    return render(request, 'dashboard/admin_collabs.html', {'collabs': collabs})

@login_required
def admin_activities(request):
    if request.user.role != 'admin':
        raise PermissionDenied
    activities = Activity.objects.all().order_by('-created_at', '-pk')
    activities = Paginator(activities.select_related('startup','user'), 24).get_page(request.GET.get('page'))
    return render(request, 'dashboard/admin_activities.html', {'activities': activities})




@login_required
def global_search(request):
    from django.shortcuts import redirect
    from django.urls import reverse
    
    query = request.GET.get("q", "").strip()
    
    # Smart Search Routes
    q_lower = query.lower()
    if q_lower == 'settings':
        return redirect('dashboard:settings')
    elif q_lower in ['dashboard', 'home']:
        return redirect('dashboard:home')
    elif q_lower == 'profile':
        return redirect('dashboard:profile')
    elif q_lower in ['job', 'jobs', 'career', 'careers']:
        return redirect('incubator:job_directory')
        
    startups = []
    users = []
    events = []
    jobs = []
    
    if query:
        startups = Startup.objects.filter(
            Q(name__icontains=query) | Q(tagline__icontains=query) | Q(category__icontains=query),
            incubation_status__in=["active", "completed"]
        ).distinct()
        
        users = User.objects.filter(
            Q(username__icontains=query) | Q(first_name__icontains=query) | Q(last_name__icontains=query)
        ).filter(is_active=True).exclude(id=request.user.id).select_related('investor_profile').distinct()
        
        now = timezone.now()
        events = Event.objects.filter(
            Q(title__icontains=query) | Q(description__icontains=query),
            start_datetime__gte=now,
            status="upcoming"
        ).distinct()
        
        jobs = JobPosting.objects.filter(
            Q(title__icontains=query) | Q(description__icontains=query),
            Q(application_deadline__isnull=True) | Q(application_deadline__gte=timezone.localdate()),
            status="published"
        ).distinct()

    return render(request, "dashboard/search_results.html", {
        "query": query,
        "startups": startups,
        "users": users,
        "events": events,
        "jobs": jobs,
    })


@login_required
def settings_view(request):
    """
    User settings view for managing profile, theme preferences, and account details.
    """
    from django.contrib.auth.forms import PasswordChangeForm
    from django.contrib.auth import update_session_auth_hash
    from django.contrib import messages
    
    if request.method == 'POST':
        form = PasswordChangeForm(request.user, request.POST)
        if form.is_valid():
            user = form.save()
            # Updating the password logs out all other sessions for the user
            # except the current one.
            update_session_auth_hash(request, user)
            messages.success(request, 'Your password was successfully updated!')
            return redirect('dashboard:settings')
        else:
            messages.error(request, 'Please correct the error below.')
    else:
        form = PasswordChangeForm(request.user)

    context = {
        'user': request.user,
        'password_form': form
    }
    return render(request, 'dashboard/settings.html', context)




