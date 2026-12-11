export const DEFAULT_PROMPT = `Analyze visible foot-to-ball contacts in this football drill.
Count one touch per distinct contact. Exclude bounces, near misses and inferred contacts.
Return whole-clip total, left and right counts or null when a count is indeterminate.
Use the player's anatomical left and right. If the contact is clear but the foot is
unclear, set its foot to unknown. Include only observed contacts in events and use
seconds relative to the beginning of the video, with fractional seconds if supported.
Use complete coverage only when the contact list covers the entire clip. Mark gaps,
occlusion and uncertainty in observations using times relative to the clip start.
Do not generate regular timestamps to fill gaps. Confidence is an estimate from 0 to 1.
Describe the drill and report a qualitative movement speed.`;
