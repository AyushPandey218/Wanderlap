# Changelog

Each version's section becomes the notes of its GitHub release and is shown in the app's update sheet.

## Unreleased

- **Demo Mode.** Ride without a bike, on your phone or in any browser. A simulated bike rides the day's route up to ten times faster, about a minute for a 3 km route, or at real speed. Demo rides are labelled and never change your journey, streak or totals.
- **3D street view.** See the ride from street level, with the route's real buildings, street lamps, rain, snow and storms. With a real bike the map stays the default; switch any time during a ride or under Profile → Riding.
- **Cinema Story.** Tap the Film button to swap the panels for four chapters about the places you pass. Peek stats brings the numbers back for a moment.
- **Weather sound.** Rain, wind, thunder and tyres on the road, made in the app. Off by default.
- **Random daily.** A setting on the route card shows that each day's route is drawn at random from your current stage's pool, and how many routes are left in the draw.
- **Sticker.** Share a see-through picture of your route and stats to lay over your own photo.
- **Fixed:** in the browser, the ride map could go blank during a ride.

## 0.6.0

- **Export a ride.** On the ride summary, tap the download icon or choose Export GPX under Share. Android lets you choose where to save the file. The track follows your virtual route.
- **Record heart rate.** If your bike sends heart rate over Bluetooth, the summary shows your average BPM and the GPX includes available readings. Older rides still open normally.
- **Share your Ride Invoice.** The new card shows your route, key stats and up to three splits.

Thanks to @moose-lab for contributing these features in #1, integrated with Android fixes in #2.

## 0.5.1

- **Smarter reminders.** A morning nudge with today's route, and an evening reminder when your streak is about to end at midnight. Both skip days you've already ridden. No more time picker.
- Wanderlap asks once, on first launch, whether it may send notifications.

## 0.5.0

- **Native ride map.** The ride map is now drawn by Android itself (MapLibre Native) instead of inside the app's web view — no more black screens mid-ride, and smoother at the same time.
- **Today's route is saved for offline.** The map around your route downloads in the background, so the ride doesn't depend on your connection.
- **Every Google account on your phone** now shows in the sign-in sheet, not just the last one you used.

## 0.4.1

- **Smoother ride map.** Fixes the map going black during rides: the map draws less on the GPU, only redraws when you move, and switches to a lighter map straight away if the phone's graphics reset.
- The glass effect on the ride map is now optional (Profile → Riding), off by default.
- **New Google account picker.** Sign-in uses Android's modern account sheet.
- Profile shows how often the map had to restart on your last ride.

## 0.4.0

- **Sign in with Google.** Your journey is saved to a Google Sheet in your own Drive (Rides, RideData, Journey and Profile tabs). Reinstall, sign in, and everything comes back.
- **All rides and ride details.** Every ride with its map, speed, cadence and power charts, per-km splits and the sights you passed.
- **In-app updates.** Wanderlap checks GitHub for new versions and installs them for you.
- Live weather and local time for each city, landmarks on the route, passport stamps, a daily reminder and share cards.
- Demo rides and voice alerts removed.
- Weight setting in Profile.

## 0.3.0

- New name and look: Wanderlap, with the Route W logo, splash screen and startup animation.
- New home screen, smooth page transitions and a 5-second countdown before each ride.
