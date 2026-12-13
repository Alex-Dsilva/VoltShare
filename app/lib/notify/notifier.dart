import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:intl/intl.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

/// Phone notifications. The base class does nothing (tests, and before [init]); main() swaps in [LocalNotifier].
// shortcut: these are notifications the phone schedules itself, not server push. Server push (host accepted, host confirmed
// payment) needs Firebase Cloud Messaging: add google-services.json, firebase_messaging, and a send call in server/bookings.js.
class Notifier {
  static Notifier instance = Notifier();

  Future<void> init() async {}

  /// "Booking confirmed" now, and a reminder 15 minutes before the slot.
  Future<void> bookingConfirmed({required String bookingId, required String place, required String amount, required DateTime startsAt}) async {}

  /// A live countdown in the notification shade until [endsAt], plus "10 minutes left" and "time's up" alerts.
  Future<void> startChargingTimer({required String bookingId, required String place, required DateTime endsAt}) async {}

  Future<void> stopChargingTimer(String bookingId) async {}
}

class LocalNotifier extends Notifier {
  final _plugin = FlutterLocalNotificationsPlugin();

  static const _timer = AndroidNotificationDetails(
    'charging_timer',
    'Charging timer',
    channelDescription: 'A live countdown while your vehicle charges',
    importance: Importance.low,
    priority: Priority.low,
    ongoing: true,
    autoCancel: false,
    onlyAlertOnce: true,
    category: AndroidNotificationCategory.progress,
  );
  static const _alerts = NotificationDetails(
    android: AndroidNotificationDetails(
      'booking_alerts',
      'Booking alerts',
      channelDescription: 'Booking confirmed, slot starting, charging almost done',
      importance: Importance.high,
      priority: Priority.high,
    ),
  );

  // Ids per booking: one block of four so the timer, its alerts and the reminder never collide.
  int _id(String bookingId, int slot) => (bookingId.hashCode & 0x0fffffff) * 4 + slot;

  @override
  Future<void> init() async {
    tzdata.initializeTimeZones();
    await _plugin.initialize(settings: const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher')));
    await _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()?.requestNotificationsPermission();
  }

  Future<void> _at(int id, DateTime when, String title, String body) async {
    if (!when.isAfter(DateTime.now())) return;
    await _plugin.zonedSchedule(
      id: id,
      scheduledDate: tz.TZDateTime.from(when, tz.UTC),
      notificationDetails: _alerts,
      // Inexact needs no special permission; Android may deliver it a minute or two late.
      androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
      title: title,
      body: body,
    );
  }

  @override
  Future<void> bookingConfirmed({required String bookingId, required String place, required String amount, required DateTime startsAt}) async {
    try {
      await _plugin.show(id: _id(bookingId, 3), title: 'Booking confirmed', body: '$place · pay the host $amount by UPI', notificationDetails: _alerts);
      await _at(_id(bookingId, 3), startsAt.subtract(const Duration(minutes: 15)), 'Your slot starts in 15 minutes', place);
    } on Object {
      // Notifications are a convenience; the booking stands without them.
    }
  }

  @override
  Future<void> startChargingTimer({required String bookingId, required String place, required DateTime endsAt}) async {
    try {
      final ms = endsAt.difference(DateTime.now()).inMilliseconds;
      if (ms <= 0) return;
      await _plugin.show(
        id: _id(bookingId, 0),
        title: 'Charging at $place',
        body: 'Ends at ${DateFormat('h:mm a').format(endsAt.toLocal())}',
        notificationDetails: NotificationDetails(
          android: AndroidNotificationDetails(
            _timer.channelId,
            _timer.channelName,
            channelDescription: _timer.channelDescription,
            importance: _timer.importance,
            priority: _timer.priority,
            ongoing: true,
            autoCancel: false,
            onlyAlertOnce: true,
            category: _timer.category,
            showWhen: true,
            when: endsAt.millisecondsSinceEpoch,
            usesChronometer: true,
            chronometerCountDown: true,
            timeoutAfter: ms,
          ),
        ),
      );
      await _at(_id(bookingId, 1), endsAt.subtract(const Duration(minutes: 10)), '10 minutes of charging left', '$place · unplug and move on time');
      await _at(_id(bookingId, 2), endsAt, 'Charging time is up', '$place · please unplug and free the spot');
    } on Object {
      // as above
    }
  }

  @override
  Future<void> stopChargingTimer(String bookingId) async {
    for (final slot in [0, 1, 2]) {
      try {
        await _plugin.cancel(id: _id(bookingId, slot));
      } on Object {
        // already gone
      }
    }
  }
}
