import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../strings.dart';
import '../util/errors.dart';
import '../util/money.dart';
import '../util/upi.dart';

String statusLabel(String status) => switch (status) {
      'CONFIRMED' => Strings.statusConfirmed,
      'CHECKED_IN' => Strings.statusCheckedIn,
      'COMPLETED' => Strings.statusCompleted,
      'NO_SHOW' => Strings.statusNoShow,
      'CANCELLED' => Strings.statusCancelled,
      _ => status,
    };

String _serviceLabel(ServiceType s) => switch (s) {
      ServiceType.both => Strings.serviceBoth,
      ServiceType.charging => Strings.serviceCharging,
      ServiceType.parking => Strings.serviceParking,
      ServiceType.overnight => Strings.serviceOvernight,
    };

/// The driver's bookings, with the buttons to pay the host, check in and cancel.
class BookingsScreen extends StatefulWidget {
  const BookingsScreen({
    super.key,
    required this.api,
    required this.launch,
    required this.copy,
    this.now = DateTime.now,
    this.refresh,
  });

  final ApiClient api;

  /// Opens a link in another app; false when nothing could handle it.
  final Future<bool> Function(Uri) launch;
  final Future<void> Function(String) copy;
  final DateTime Function() now;

  /// Reload whenever this notifies (the shell pings it when the tab opens or a booking is made).
  final Listenable? refresh;

  @override
  State<BookingsScreen> createState() => _BookingsScreenState();
}

class _BookingsScreenState extends State<BookingsScreen> {
  List<Booking> _bookings = const [];
  String? _error;
  bool _loading = true;
  final _busy = <String>{};

  @override
  void initState() {
    super.initState();
    widget.refresh?.addListener(_load);
    _load();
  }

  @override
  void dispose() {
    widget.refresh?.removeListener(_load);
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final bookings = await widget.api.myBookings();
      if (mounted) setState(() => _bookings = bookings);
    } on Object catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _snack(String text) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  /// Runs [action] for one booking at a time, so a double tap cannot send it twice.
  Future<void> _once(Booking b, Future<void> Function() action) async {
    if (!_busy.add(b.id)) return;
    setState(() {});
    try {
      await action();
    } on Object catch (e) {
      _snack(errorText(e));
    } finally {
      _busy.remove(b.id);
      if (mounted) setState(() {});
    }
  }

  Future<void> _pay(Booking b) => _once(b, () async {
        final p = b.payment!;
        final vpa = p.payeeVpa;
        if (vpa == null) return; // the Pay button is not shown without one
        final link = upiUri(
          vpa: vpa,
          name: p.payeeName.isEmpty ? b.listingTitle : p.payeeName,
          amountPaise: p.amountPaise,
          note: p.note,
        );
        if (!await widget.launch(Uri.parse(link))) {
          await widget.copy(vpa);
          _snack(Strings.upiNotOpened(vpa));
        }
      });

  Future<void> _copy(Booking b) async {
    final vpa = b.payment?.payeeVpa;
    if (vpa == null) return;
    await widget.copy(vpa);
    _snack(Strings.upiCopied(vpa));
  }

  Future<void> _checkIn(Booking b) => _once(b, () async {
        await widget.api.checkIn(b.id);
        await _load();
      });

  Future<void> _cancel(Booking b) async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text(Strings.cancelConfirmTitle),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text(Strings.keepBooking)),
          TextButton(onPressed: () => Navigator.pop(context, true), child: const Text(Strings.yesCancel)),
        ],
      ),
    );
    if (yes != true) return;
    await _once(b, () async {
      try {
        await widget.api.cancel(b.id);
      } finally {
        await _load(); // either way, show the server's current state
      }
    });
  }

  bool _upcoming(Booking b) => (b.status == 'CONFIRMED' || b.status == 'CHECKED_IN') && b.endAt.isAfter(widget.now());

  /// Check-in opens 30 minutes before the start and closes 15 minutes after (the server decides; this is the hint).
  bool _inCheckInWindow(Booking b) {
    final now = widget.now();
    return !now.isBefore(b.startAt.subtract(const Duration(minutes: 30))) && !now.isAfter(b.startAt.add(const Duration(minutes: 15)));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SafeArea(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
            child: Text(Strings.bookingsTitle, style: theme.textTheme.headlineSmall),
          ),
          Expanded(child: _body(theme)),
        ],
      ),
    );
  }

  Widget _body(ThemeData theme) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(_error!, textAlign: TextAlign.center),
              const SizedBox(height: 12),
              FilledButton.tonal(onPressed: _load, child: const Text(Strings.retry)),
            ],
          ),
        ),
      );
    }
    final upcoming = _bookings.where(_upcoming).toList();
    final past = _bookings.where((b) => !_upcoming(b)).toList();
    return RefreshIndicator(
      onRefresh: _load,
      child: _bookings.isEmpty
          ? ListView(children: [
              const Padding(padding: EdgeInsets.all(32), child: Text(Strings.noBookings, textAlign: TextAlign.center)),
            ])
          : ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              children: [
                if (upcoming.isNotEmpty) _header(theme, Strings.upcoming),
                for (final b in upcoming) _card(theme, b),
                if (past.isNotEmpty) _header(theme, Strings.past),
                for (final b in past) _card(theme, b),
              ],
            ),
    );
  }

  Widget _header(ThemeData theme, String text) =>
      Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 4), child: Text(text, style: theme.textTheme.titleMedium));

  Widget _card(ThemeData theme, Booking b) {
    final busy = _busy.contains(b.id);
    final live = b.payment != null;
    final canPay = b.payment?.payeeVpa != null;
    final paid = b.paidConfirmedAt != null;
    final when = DateFormat('EEE d MMM, h:mm a').format(b.startAt.toLocal());
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(child: Text(b.listingTitle, style: theme.textTheme.titleMedium)),
                Chip(label: Text(statusLabel(b.status))),
              ],
            ),
            Text('$when · ${Strings.hoursText(b.durationHours)}'),
            Text('${_serviceLabel(b.service)} · ${rupees(b.amountPaise)}'),
            if (b.listingAddress.isNotEmpty) Text(b.listingAddress, style: theme.textTheme.bodySmall),
            if (live && b.hostPhone != null) Text(Strings.hostPhoneLabel(b.hostPhone!)),
            if (live && !canPay && !paid) Text(Strings.hostNoUpi, style: theme.textTheme.bodySmall),
            if (paid)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Row(children: [
                  Icon(Icons.check_circle, size: 18, color: theme.colorScheme.primary),
                  const SizedBox(width: 6),
                  const Text(Strings.hostConfirmedPayment),
                ]),
              ),
            if (live || b.status == 'CONFIRMED')
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  children: [
                    if (canPay && !paid)
                      FilledButton.icon(
                        key: const Key('pay-host'),
                        icon: const Icon(Icons.payments_outlined),
                        label: const Text(Strings.payHost),
                        onPressed: busy ? null : () => _pay(b),
                      ),
                    if (canPay)
                      OutlinedButton(key: const Key('copy-upi'), onPressed: () => _copy(b), child: const Text(Strings.copyUpiId)),
                    if (b.status == 'CONFIRMED')
                      FilledButton.tonal(
                        key: const Key('check-in'),
                        onPressed: !busy && _inCheckInWindow(b) ? () => _checkIn(b) : null,
                        child: const Text(Strings.imHere),
                      ),
                    if (b.status == 'CONFIRMED' && !paid)
                      TextButton(
                        key: const Key('cancel-booking'),
                        onPressed: busy ? null : () => _cancel(b),
                        child: const Text(Strings.cancelBooking),
                      ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}
