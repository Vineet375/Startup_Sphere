"""End-to-end checks with synthetic users and small, isolated uploads."""
from datetime import timedelta
from unittest.mock import patch

from django.core import mail
from django.core.files.base import ContentFile
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from core.models import User
from . import models as m


class ReleaseTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        for role in ('founder', 'mentor', 'admin', 'investor', 'applicant'):
            setattr(cls, role, User.objects.create_user(role, role+'@example.org', 'test-password', role=role))
        cls.member = User.objects.create_user('member', role='founder')
        cls.startup = s = m.Startup.objects.create(name='Orchard', founder=cls.founder,
                                                  mentor=cls.mentor, incubation_status='active')
        cls.link = m.TeamMember.objects.create(startup=s, user=cls.member, status='active')
        cls.idea = m.Idea.objects.create(startup=s, creator=cls.founder, title='Prototype')
        cls.milestone = m.Milestone.objects.create(startup=s, title='Demo')
        cls.doc = m.Document.objects.create(startup=s, title='Notes', file=ContentFile(b'%PDF-1.7', name='notes.pdf'))
        cls.evaluation = m.Evaluation.objects.create(startup=s, evaluator=cls.mentor, innovation_score=6,
            market_potential_score=7, business_model_score=8, team_score=9, execution_score=7)
        later = timezone.now()+timedelta(days=1)
        cls.event = m.Event.objects.create(title='Demo', capacity=1, start_datetime=later,
                                          end_datetime=later+timedelta(hours=1))
        cls.collab = m.CollaborationRequest.objects.create(requester=cls.founder, recipient=cls.mentor,
                                                           status='accepted', title='Project')
        m.InvestorProfile.objects.create(user=cls.investor)
        cls.round = m.FundingRound.objects.create(startup=s, round_name='Seed', target_amount=1000,
            minimum_amount=100, opening_date=timezone.localdate(), closing_date=later.date(), status='open')
        cls.funding = m.FundingApplication.objects.create(funding_round=cls.round, investor=cls.investor,
                                                          requested_amount=100)
        cls.meeting = m.InvestorMeeting.objects.create(funding_application=cls.funding,
                                                       organizer=cls.founder, scheduled_at=later)
        cls.job = m.JobPosting.objects.create(startup=s, title='Engineer', status='published', created_by=cls.founder)
        cls.application = m.JobApplication.objects.create(job=cls.job, applicant=cls.applicant, resume='resumes/cv.pdf')
        cls.interview = m.Interview.objects.create(application=cls.application, interviewer=cls.founder,
                                                   scheduled_at=later)

    def page(self, name, obj=None):
        return reverse('incubator:'+name, args=[obj.pk] if obj else [])

    def test_render_workspaces_and_nullable_relations(self):
        for role in ('admin', 'mentor', 'founder', 'investor', 'applicant'):
            self.client.force_login(getattr(self, role))
            with self.subTest(role=role):
                self.assertContains(self.client.get(reverse('dashboard:home')), 'sidebarMenu')
        for role, obj, names in (
            ('founder', None, 'startup_detail startup_edit idea_list idea_create notification_list team_list '
             'team_chat team_invite document_list document_upload startup_directory event_list collaboration_directory '
             'collaboration_list messages_list investor_directory funding_round_list funding_round_create '
             'funding_application_list job_posting_list job_directory job_posting_create job_application_list api_ideas api_startups'),
            ('founder', self.startup, 'startup_detail_id team_chat_id team_list_id document_list_id startup_public_profile evaluation_list'),
            ('founder', self.idea, 'idea_edit idea_detail idea_submit'),
            ('founder', self.doc, 'document_edit'),
            ('founder', self.link, 'team_member_edit'),
            ('founder', self.collab, 'collaboration_detail'),
            ('founder', self.applicant, 'collaboration_request_create'),
            ('founder', self.event, 'event_detail'),
            ('admin', self.event, 'event_edit event_participants'),
            ('admin', self.startup, 'evaluation_create'),
            ('mentor', self.startup, 'milestone_create'),
            ('mentor', self.milestone, 'milestone_update'),
            ('mentor', self.evaluation, 'evaluation_edit'),
            ('mentor', None, 'event_create'),
            ('investor', None, 'investor_profile_edit'),
            ('founder', self.investor, 'investor_profile_detail'),
            ('founder', self.round, 'funding_round_detail funding_round_edit'),
            ('founder', self.funding, 'funding_application_detail investor_meeting_create'),
            ('founder', self.meeting, 'investor_meeting_detail'),
            ('founder', self.job, 'job_posting_detail job_posting_edit'),
            ('founder', self.application, 'job_application_detail interview_create'),
            ('founder', self.interview, 'interview_update'),
        ):
            self.client.force_login(getattr(self, role))
            for name in names.split():
                with self.subTest(route=name):
                    self.assertEqual(self.client.get(self.page(name, obj)).status_code, 200)
        self.client.force_login(self.admin)
        for name in ('profile settings global_search admin_users admin_startups admin_ideas admin_events '
                     'admin_collaborations admin_activities').split():
            with self.subTest(route=name):
                self.assertEqual(self.client.get(reverse('dashboard:'+name)).status_code, 200)

    def test_hire_once(self):
        self.client.force_login(self.founder)
        for _ in range(2):
            self.client.post(self.page('job_application_detail', self.application), {'status':'hired'})
        self.application.refresh_from_db()
        self.assertEqual(self.application.status, 'hired')
        self.assertEqual(m.TeamMember.objects.filter(user=self.applicant, status='active').count(), 1)
        self.assertEqual(self.applicant.notifications.count(), 1)

    def test_hire_rolls_back_on_failure(self):
        self.client.force_login(self.founder)
        original = self.application.status
        with patch.object(m.Notification.objects, 'create', side_effect=RuntimeError), self.assertRaises(RuntimeError):
            self.client.post(self.page('job_application_detail', self.application), {'status':'hired'})
        self.application.refresh_from_db()
        self.assertEqual(self.application.status, original)
        self.assertFalse(m.TeamMember.objects.filter(user=self.applicant).exists())

    def test_revocation_covers_files_and_api(self):
        api = self.page('api_startups')
        self.assertEqual(self.client.get(api).status_code, 302)
        self.client.force_login(self.member)
        self.assertEqual(self.client.get(api).json()['count'], 1)
        response = self.client.get(self.doc.file.url)
        self.assertEqual(b''.join(response.streaming_content), b'%PDF-1.7')
        self.assertRedirects(self.client.get(self.page('job_posting_create')), self.page('register_startup'),
                             fetch_redirect_response=False)
        self.link.delete()
        self.assertEqual(self.client.get(api).json()['count'], 0)
        self.assertEqual(self.client.get(self.doc.file.url).status_code, 404)

    def test_event_capacity_and_methods(self):
        url = self.page('event_register', self.event)
        self.client.force_login(self.founder)
        self.assertEqual(self.client.get(url).status_code, 405)
        self.assertFalse(self.event.participations.exists())
        self.client.post(url)
        self.client.force_login(self.member)
        self.client.post(url)
        self.assertEqual(self.event.participations.get().participant, self.founder)

    def test_review_and_decision(self):
        self.client.force_login(self.founder)
        self.client.post(self.page('idea_submit', self.idea))
        self.client.force_login(self.mentor)
        self.client.post(self.page('mark_under_review', self.idea))
        self.client.post(self.page('decide_idea', self.idea), {'decision':'approved', 'reason':'Validated'})
        self.idea.refresh_from_db()
        self.assertEqual(self.idea.status, 'approved')
        self.assertTrue(self.idea.submitted_at <= self.idea.under_review_at <= self.idea.decision_at)

    def test_recovery_and_public_pages(self):
        for route in ('health', 'core:landing', 'accounts:login', 'accounts:register', 'accounts:reset',
                      'accounts:reset_sent', 'accounts:reset_done'):
            self.assertEqual(self.client.get(reverse(route)).status_code, 200)
        self.client.post(reverse('accounts:reset'), {'email':self.founder.email})
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('/reset/confirm/', mail.outbox[0].body)

    def test_admin_assignment(self):
        url = reverse('dashboard:admin_startups')
        data = {'startup':self.startup.pk, 'mentor':''}
        self.client.force_login(self.member)
        self.assertEqual(self.client.post(url, data).status_code, 403)
        self.client.force_login(self.admin)
        self.client.post(url, data)
        self.startup.refresh_from_db()
        self.assertIsNone(self.startup.mentor)
        self.client.post(url, dict(data, mentor=self.mentor.pk))
        self.assertTrue(self.mentor.notifications.filter(notification_type='mentor_assigned').exists())
