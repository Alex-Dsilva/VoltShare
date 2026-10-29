import '../api/models.dart';

const _live = {'CONFIRMED', 'CHECKED_IN', 'COMPLETED'};

/// What the host has been paid today (payments they confirmed on today's local date) and what is still
/// owed on live bookings. Cancelled and no-show bookings count toward neither.
({int confirmedToday, int awaiting}) earnings(List<HostBooking> bookings, DateTime now) {
  final today = now.toLocal();
  var confirmed = 0;
  var awaiting = 0;
  for (final b in bookings) {
    if (!_live.contains(b.status)) continue;
    final paid = b.paidConfirmedAt?.toLocal();
    if (paid == null) {
      awaiting += b.amountPaise;
    } else if (paid.year == today.year && paid.month == today.month && paid.day == today.day) {
      confirmed += b.amountPaise;
    }
  }
  return (confirmedToday: confirmed, awaiting: awaiting);
}
