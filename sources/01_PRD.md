# Job Application Copilot — PRD V0.1

## 1. Objective

Build a browser extension that reduces the repetitive work involved in job applications while improving the relevance of submitted resumes.

The product combines:

- structured career data
- job description analysis
- resume tailoring
- application form autofill

## 2. Target User

Primary users:

- students applying for internships
- new graduates
- candidates applying to multiple jobs
- users applying across multiple recruitment platforms

## 3. Key User Problems

### P1. Repetitive form filling

The same fields are repeatedly requested:

- name
- email
- phone
- education
- experience
- salary
- location

### P2. Resume tailoring is repetitive

Users repeatedly need to decide:

- which experiences to include
- which bullet points matter
- what keywords to emphasize
- how to modify wording without fabricating facts

### P3. Career information is fragmented

Career information currently exists across:

- resumes
- documents
- application systems
- notes
- previous answers

There is no structured single source of truth.

## 4. Main Functional Modules

### 4.1 Profile

Contains stable user information.

Includes:

- basic information
- personal information
- job preferences
- contact information
- languages
- awards

### 4.2 Education

Stores structured education records.

### 4.3 Experience Bank

Stores reusable career evidence.

Experience types:

- WORK
- INTERNSHIP
- PROJECT
- CAMPUS
- RESEARCH
- VOLUNTEER
- COMPETITION

Each Experience may contain:

- Fact
- Metric
- Project
- Skill
- Bullet
- Bullet Version

### 4.4 Job

Represents a target job.

Contains:

- company
- position
- location
- URL
- raw JD
- source platform

### 4.5 JD Analysis

Transforms raw JD into structured requirements.

Outputs:

- responsibilities
- must-have requirements
- nice-to-have requirements
- skills
- tools
- keywords
- seniority
- role archetype
- priority dimensions

### 4.6 Resume Match

Matches the user's evidence against job requirements.

Outputs:

- overall match score
- matched skills
- missing skills
- relevant experiences
- recommended bullets
- rewrite recommendations

### 4.7 Resume Tailoring

Creates a job-targeted resume using existing career evidence.

Permitted operations:

- select experience
- remove low relevance experience
- select bullet versions
- rewrite bullet versions
- reorder experience
- reorder bullets
- align terminology with JD

Forbidden operation:

- changing the underlying facts

### 4.8 Application Field Detection

Detects application form fields from the page DOM.

Example:

"Highest Education"

→ semantic type:

education.highest_degree

### 4.9 Field Mapping

Maps application fields to Career Database fields.

Three mapping levels:

Level 1: Direct value

Example: Email → profile.email

Level 2: Formatted value

Example: 2026-08 → August 2026

Level 3: Generated value

Example: Why do you want to join us?

### 4.10 Dynamic Answers

Generates application answers using:

```text
USER EVIDENCE
+ JOB CONTEXT
+ QUESTION INTENT
```

Examples:

- Why this company?
- Why this role?
- Career plan
- Strengths
- Self introduction
- Achievement
- Leadership example

## 5. MVP User Journey

```text
Profile Setup
↓
Experience Bank
↓
Open Job
↓
Analyze JD
↓
Resume Match
↓
Tailor Resume
↓
Open Application
↓
Detect Fields
↓
Autofill
↓
Review
↓
Manual Submit
```

## 6. Autofill Confidence

Suggested initial thresholds:

```text
confidence >= 0.95
→ autofill

0.75 <= confidence < 0.95
→ fill + ask user to verify

confidence < 0.75
→ do not autofill
```

## 7. Sensitive Fields

Sensitive or legally meaningful fields should require explicit user confirmation.

Examples:

- ID number
- passport
- salary
- date of birth
- background check
- work authorization
- declarations
- electronic signature

## 8. Success Criteria

The MVP should prove four things:

1. Career information can be structured once and reused.
2. Job requirements can be reliably converted into structured data.
3. Resume tailoring can improve relevance without inventing facts.
4. Application forms can be filled with minimal manual work.
