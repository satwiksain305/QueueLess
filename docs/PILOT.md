# Real-user pilot checklist

## Current evidence

- [x] Staging owner confirmed sign-in, dashboard and queue controls.
- [x] Browser checks covered joining, polling, ticket reload and cancellation. QueueCast responded on repeat checks.
- [ ] **Physical QR scan** on two phones using the procedure below.
- [ ] **Second real owner** in a separate browser profile. With approved test accounts, confirm B cannot list, read or change A's test queue. Check that the queue and audit history remain unchanged. Repeat in reverse.
- [ ] After Render sleeps, time sign-in and QueueCast recovery. Record response status and elapsed time without credentials. The original timeout remains unexplained.

## Phone QR check on HTTPS staging

1. Sign in on the laptop at the staging address. Open the demo queue, select **Open queue** if closed and scroll to **Share this queue**.
2. Scan the QR with the phone camera. Check that the link uses the staging HTTPS host and the public `/q/` path. Localhost and plain HTTP over Wi-Fi can prevent ticket creation because the browser requires a secure context for `crypto.randomUUID()`.
3. Tap **Join or resume ticket**. Record the token and reload the same tab. Confirm the same ticket returns. Keep that tab visible for turn alerts.
4. Open **QueueCast** on the laptop. Select **Call next** in the owner view. Check the phone's turn alert and public token after polling. Select **Start service** and **Complete service** and verify the final state on the phone.
5. Repeat with a second phone to check position changes and FlexTurn. Check that an unrelated browser cannot open the first phone's private ticket.

## Pilot gates

- [ ] Pick one business, one counter and a short test window. Assign a staff lead, a support contact and a fallback paper queue.
- [ ] Verify email delivery, registration, sign-out and the password recovery procedure on staging.
- [ ] Apply the approved migrations and verify restricted grants, RLS, concurrent joins, replayed joins and the one-slot rule on the dedicated test project.
- [ ] Open a queue from a laptop. Scan its QR on two separate phones, then confirm correct FIFO tokens, position changes and turn alerts. Cover pause, resume, cancellation, missed turn, recall, completion and FlexTurn moving a ticket to the tail.
- [ ] Open QueueCast on a separate screen and verify that it shows display tokens only. Confirm an unbound browser cannot retrieve a private ticket.
- [ ] Disconnect and reconnect a phone and the laptop. Check stale warnings, recovery and the staff fallback if connectivity or hosting fails.
- [ ] Confirm privacy and terms copy, consent or notice, retention, deletion and owner support. Confirm who can view hosting logs.
- [ ] Check keyboard navigation, focus, mobile contrast, light and dark themes, screen-reader status announcements and reduced motion.
- [ ] Establish a max queue size, monitor errors and latency, and agree when to end the pilot or switch to paper. Review outcomes before widening access.
