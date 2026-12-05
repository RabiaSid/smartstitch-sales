# SmartStitch HTML email templates

Branded, email-safe (tables + inline styles, 600px, mobile stacking, bulletproof button).
They are already in the app (Templates page / Campaigns → "HTML: ..."). These files are copies
you can open in a browser or reuse elsewhere (e.g. Resend).

Variables filled per person: {{contact.firstName}} {{contact.name}} {{company.name}}
{{sender.name}} {{sender.phone}} {{unsubscribe_url}}
Any other {{variable}} becomes a field you fill once per campaign.

Images must be public https URLs (host them on smartstitch.online). Keep {{unsubscribe_url}} in the footer.

## Editorial kit (`editorial/`)
8 fashion-style layouts: new collection lookbook, product spotlight, bulk offer, fabric & GSM guide,
production slots, welcome / how we work, sample follow-up, newsletter.
`{{key|Default text}}` = optional (default used if left empty). `{{xxx.image_url}}` = add your photo link.
Photo sizes: hero 1200x880, grid 600x750, features/stories 1040x700.
