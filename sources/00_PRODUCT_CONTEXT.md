# Job Application Copilot — Product Context

## 1. Product Definition

Job Application Copilot is a browser-based job application assistant.

The user maintains one structured career database containing:

- Profile
- Education
- Experience
- Projects
- Metrics
- Skills
- Resume content

The system uses this information to:

1. Detect a job posting
2. Parse the JD
3. Match the JD against the user's experience
4. Tailor the resume
5. Detect application form fields
6. Map user data to form fields
7. Generate answers to dynamic questions
8. Autofill the application
9. Let the user review and submit manually

Core workflow:

```text
USER
→ EXPERIENCE BANK
→ JOB
→ JD ANALYSIS
→ RESUME MATCH
→ RESUME TAILORING
→ APPLICATION
→ FIELD MAPPING
→ AUTOFILL
```

## 2. Core Product Problem

Job applications repeatedly require users to:

- re-enter personal information
- copy education and work experience
- modify resumes for different jobs
- rewrite similar application questions
- manually fill similar application forms

The product should convert this process from:

Job → manually prepare everything

into:

Job → AI prepares application → user reviews → submit

## 3. Product Principle

The system is not merely an autofill extension.

The actual product is a structured career knowledge base plus AI application engine.

## 4. Core Source of Truth

The primary source of truth is the user's Career Database.

Resume files are outputs, not primary data.

Core model:

```text
FACT
→ SKILL / METRIC / PROJECT
→ BULLET
→ BULLET VERSION
→ RESUME
```

## 5. AI Safety Rule

AI may:

- rewrite
- shorten
- reorder
- select
- emphasize
- translate

AI must NOT:

- invent work experience
- invent metrics
- invent responsibilities
- invent projects
- claim use of tools not supported by evidence

## 6. MVP Scope

V0.1 should support:

- Profile management
- Experience Bank
- JD parsing
- JD analysis
- Experience matching
- Resume tailoring
- Application field detection
- Field mapping
- Autofill
- User review

V0.1 does NOT need:

- automatic job search
- automatic application submission
- email tracking
- interview CRM
- offer management
- fully autonomous job application

## 7. Core Product Loop

The MVP succeeds if this workflow works reliably:

1. User creates profile
2. User imports or creates experience
3. User opens a job description
4. Extension detects the job
5. User clicks Analyze Job
6. System creates JD Analysis
7. System matches relevant experience
8. User clicks Tailor Resume
9. System generates targeted resume
10. User opens application page
11. Extension detects fields
12. System fills high-confidence fields
13. User checks generated answers
14. User manually submits
