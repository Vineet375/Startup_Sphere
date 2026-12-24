# Application data model

Django migrations in core and incubator define the schema. Standard Django auth, admin, session and migration tables are omitted here.

```mermaid
erDiagram
    User ||--o| Startup : owns
    User o|--o{ Startup : mentors
    User o|--o{ TeamMember : joins
    Startup ||--o{ TeamMember : includes
    Startup ||--o{ Idea : proposes
    Idea ||--o{ Feedback : receives
    Startup ||--o{ Evaluation : receives
    Startup ||--o{ Milestone : tracks
    Startup ||--o{ Activity : logs
    Startup ||--o{ Document : stores
    Startup ||--o{ TeamMessage : contains
    User ||--o{ Notification : receives
    User ||--o{ EventParticipation : registers
    Event ||--o{ EventParticipation : tracks
    User ||--o{ CollaborationRequest : sends
    User ||--o{ CollaborationRequest : receives
    CollaborationRequest ||--o{ DirectMessage : contains
    User ||--o| InvestorProfile : publishes
    Startup ||--o{ FundingRound : raises
    FundingRound ||--o{ FundingApplication : receives
    User ||--o{ FundingApplication : offers
    FundingApplication ||--o{ InvestorMeeting : schedules
    Startup ||--o{ JobPosting : publishes
    JobPosting ||--o{ JobApplication : receives
    User ||--o{ JobApplication : submits
    JobApplication ||--o{ Interview : schedules
```

User email uniqueness ignores case for nonempty values. Pending invitations may have an email without a linked account. Idea holds the problem, solution, submission, review and final decision. A deleted organizer or uploader may leave a null reference.

PostgreSQL uses core.StoredFile to store file bytes keyed by storage name. User.avatar, Startup.logo, Document.file and JobApplication.resume keep those names. SQLite development stores the files under media instead. Application views authorize access before streaming. Back up the file store and its referring records together.
