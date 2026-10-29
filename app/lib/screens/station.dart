import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../auth/session.dart';
import '../strings.dart';
import '../util/badge_style.dart';
import '../util/errors.dart';
import '../util/report_labels.dart';
import '../util/service_icons.dart';
import '../widgets/listen_button.dart';
import 'booking_sheet.dart';
import 'report_sheet.dart';
import 'station_card.dart';

/// One place: photo, trust signals, recent reports, and the Book button.
class StationScreen extends StatefulWidget {
  const StationScreen({
    super.key,
    required this.api,
    required this.listing,
    required this.session,
    required this.onOpenTerms,
    required this.onBooked,
  });

  final ApiClient api;
  final Listing listing;
  final Session session;
  final VoidCallback onOpenTerms;
  final void Function(Booking) onBooked;

  @override
  State<StationScreen> createState() => _StationScreenState();
}

class _StationScreenState extends State<StationScreen> {
  late Listing _listing = widget.listing;
  List<ReportEntry> _reports = const [];
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final detail = await widget.api.listing(widget.listing.id);
      if (!mounted) return;
      setState(() {
        _listing = detail.listing;
        _reports = detail.reports;
        _error = null;
      });
    } on Object catch (e) {
      // The card from the list is still good enough to show and to book from.
      if (mounted) setState(() => _error = errorText(e));
    }
  }

  bool get _own => widget.session.profile?.id == _listing.hostId;

  bool get _bookable =>
      _listing.available && _listing.reliabilityScore >= 0.35 && !const ['POWER_OUTAGE', 'PHANTOM_FLAGGED'].contains(_listing.status);

  Future<void> _report() async {
    final sent = await showReportSheet(context, api: widget.api, listing: _listing);
    if (sent) await _load(); // show the new report and the updated reliability
  }

  void _openBooking() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (sheetContext) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(sheetContext).bottom),
        child: BookingSheet(
          api: widget.api,
          listing: _listing,
          session: widget.session,
          onOpenTerms: widget.onOpenTerms,
          onBooked: (booking) {
            Navigator.pop(sheetContext);
            widget.onBooked(booking);
          },
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final badge = badgeStyle(_listing.verificationBadge);
    return Scaffold(
      appBar: AppBar(title: Text(_listing.title), actions: [
        ListenButton(
          text: '${_listing.title}. ${ratesText(_listing)}. ${Strings.reliablePercent((_listing.reliabilityScore * 100).round())}',
        ),
      ]),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          _Photo(url: _listing.photoUrl),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(_listing.title, style: theme.textTheme.headlineSmall),
                const SizedBox(height: 8),
                Chip(
                  label: Text(badge.label),
                  side: BorderSide(color: badge.color),
                  labelStyle: TextStyle(color: badge.color),
                  backgroundColor: badge.color.withValues(alpha: 0.12),
                ),
                if (_listing.address.isNotEmpty) Text(_listing.address),
                if (_listing.landmark != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Row(children: [
                      const Icon(Icons.place_outlined, size: 18),
                      const SizedBox(width: 4),
                      Expanded(child: Text(_listing.landmark!)),
                    ]),
                  ),
                const SizedBox(height: 12),
                Row(children: [
                  Icon(serviceIcon(_listing.services), size: 28, color: theme.colorScheme.primary),
                  const SizedBox(width: 8),
                  Expanded(child: Text(ratesText(_listing), style: theme.textTheme.titleMedium)),
                ]),
                const SizedBox(height: 4),
                Text('${_listing.socketType} · ${Strings.reliablePercent((_listing.reliabilityScore * 100).round())}'),
                if (_listing.safetyConfirmed) ...[
                  const SizedBox(height: 12),
                  Row(children: [
                    Icon(Icons.verified_user_outlined, color: theme.colorScheme.primary),
                    const SizedBox(width: 8),
                    const Expanded(child: Text(Strings.hostConfirmedSafety)),
                  ]),
                ],
                if (!_bookable) ...[
                  const SizedBox(height: 12),
                  Text(Strings.notTakingBookings, style: TextStyle(color: theme.colorScheme.error)),
                ],
                if (_own) ...[
                  const SizedBox(height: 12),
                  const Text(Strings.yourOwnPlace),
                ] else ...[
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    key: const Key('report-button'),
                    onPressed: _report,
                    icon: const Icon(Icons.flag_outlined),
                    label: const Text(Strings.reportButton),
                  ),
                ],
              ],
            ),
          ),
          const Divider(),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: Text(Strings.recentReports, style: theme.textTheme.titleMedium),
          ),
          if (_error != null)
            Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: Text(_error!, style: TextStyle(color: theme.colorScheme.error))),
          if (_reports.isEmpty && _error == null)
            const Padding(padding: EdgeInsets.fromLTRB(16, 8, 16, 0), child: Text(Strings.noReports))
          else
            for (final r in _reports)
              ListTile(
                dense: true,
                title: Text(reportLabel(r.type)),
                subtitle: r.comment == null ? null : Text(r.comment!),
                trailing: Text(DateFormat('d MMM').format(r.createdAt.toLocal())),
              ),
        ],
      ),
      bottomNavigationBar: _own
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: FilledButton(
                  key: const Key('book-button'),
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                  onPressed: _bookable ? _openBooking : null,
                  child: const Text(Strings.bookButton),
                ),
              ),
            ),
    );
  }
}

class _Photo extends StatelessWidget {
  const _Photo({required this.url});

  final String? url;

  @override
  Widget build(BuildContext context) {
    final placeholder = Container(
      height: 180,
      color: Theme.of(context).colorScheme.surfaceContainerHighest,
      child: const Center(child: Icon(Icons.ev_station, size: 64)),
    );
    if (url == null) return placeholder;
    return Image.network(url!, height: 220, fit: BoxFit.cover, errorBuilder: (_, _, _) => placeholder);
  }
}
