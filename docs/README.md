# Pathway MVP handbook

Pathway analyzes football drill clips and presents reported touches, a left/right breakdown, and a video timeline. It also keeps a library of uploaded clips and prior runs so reviewers can revisit results without submitting them again.

## Find the right guide

| Audience | Guide | What it covers |
| --- | --- | --- |
| Coaches, reviewers, and demo operators | [UI and usage guide](user-guide.md) | Screenshots, upload, import, reuse, timeline, and manual count agreement |
| Engineers and technical reviewers | [Architecture guide](architecture.md) | Components, data flow, asynchronous processing, and design boundaries |
| Developers joining the project | [Codebase guide](codebase.md) | Directory map, entry points, and where to make common changes |
| Developers integrating with Pathway | [API reference](api-reference.md) | Local endpoints, request examples, and response contracts |
| Local operators and maintainers | [Setup and troubleshooting](operations.md) | Startup, configuration, account changes, retention, and common failures |
| QA reviewers and project stakeholders | [Validation and benchmark guide](validation.md) | Regression tests, pilot results, and how to assess future experiments |
| All readers | [Glossary](glossary.md) | UI, football, provider, and evaluation terms |

## Quick start

1. Follow [local setup](operations.md#first-time-setup) if Pathway is unconfigured.
2. Open [the local application](http://localhost:3000/) when Vite is running, or [the production build](http://127.0.0.1:5000/) when served by Express.
3. For a walkthrough without new inference, choose a clip under **Video library** and open a completed **Run history** entry.
4. Use the [benchmark guide](validation.md#what-the-pilot-measured) when presenting model performance.

The current app is a localhost, single-instance POC. The screenshots use a saved run from the openly licensed [Dynamo penalty pilot clip](https://commons.wikimedia.org/wiki/File:FC_Dynamo_Kyiv_vs_FK_Partizan_07-12-2017_(penalty_kick_for_Dynamo).webm). Source credit and timing references are recorded in the [pilot manifest](../benchmark/sources.json).
