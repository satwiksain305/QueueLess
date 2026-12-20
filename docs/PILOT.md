# Real-user pilot checklist

- [ ] Pick one business, one counter and a short test window. Assign a staff lead, a support contact and a fallback paper queue.
- [ ] Verify email delivery, registration, sign-in, sign-out, password recovery procedure and a second owner's isolation on staging.
- [ ] Apply the approved migrations and verify restricted grants, RLS, concurrent joins, replayed joins and the one-slot rule on the dedicated test project.
- [ ] Open a queue from a laptop. Scan its QR on two separate phones, then confirm correct FIFO tokens, position changes and turn alerts. Cover pause, resume, cancellation, missed turn, recall, completion and FlexTurn moving a ticket to the tail.
- [ ] Open QueueCast on a separate screen and verify that it shows display tokens only. Confirm an unbound browser cannot retrieve a private ticket.
- [ ] Disconnect and reconnect a phone and the laptop. Check stale warnings, recovery and the staff fallback if connectivity or hosting fails.
- [ ] Confirm privacy and terms copy, consent or notice, retention, deletion and owner support. Confirm who can view hosting logs.
- [ ] Check keyboard navigation, focus, mobile contrast, light and dark themes, screen-reader status announcements and reduced motion.
- [ ] Establish a max queue size, monitor errors and latency, and agree when to end the pilot or switch to paper. Review outcomes before widening access.
