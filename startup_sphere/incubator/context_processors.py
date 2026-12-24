from django.db.models import Q
from .models import Notification, Startup


def notification_processor(request):
    user = getattr(request, 'user', None)
    if not user or not user.is_authenticated:
        return {'unread_notifications_count': 0}
    workspaces = list(Startup.objects.filter(
        Q(founder=user) | Q(team_members__user=user, team_members__status='active')
    ).only('pk','name','founder_id').distinct().order_by('name'))
    return {
        'unread_notifications_count': Notification.objects.filter(recipient=user, is_read=False).count(),
        'user_workspaces': workspaces,
        'has_membership': any(s.founder_id != user.pk for s in workspaces),
    }
