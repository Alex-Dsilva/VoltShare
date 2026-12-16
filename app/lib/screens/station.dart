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
    this.onNavigate,
  });

  final ApiClient api;
  final Listing listing;
  final Session session;
  final VoidCallback onOpenTerms;
  final void Function(Booking) onBooked;

  /// Turn-by-turn to this place; hidden without it.
  final VoidCallback? onNavigate;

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
    final scheme = theme.colorScheme;
    final badge = badgeStyle(_listing.verificationBadge);
    final badgeColor = badge.strong ? scheme.primary : scheme.onSurfaceVariant;
    final muted = theme.textTheme.bodyMedium?.copyWith(color: scheme.onSurfaceVariant);
    return Scaffold(
      body: CustomScrollView(
        slivers: [
          SliverAppBar(
            pinned: true,
            expandedHeight: 260,
            title: Text(_listing.title),
            actions: [
              ListenButton(
                text: '${_listing.title}. ${ratesText(_listing)}. ${Strings.reliablePercent((_listing.reliabilityScore * 100).round())}',
              ),
            ],
            flexibleSpace: FlexibleSpaceBar(
              background: Stack(fit: StackFit.expand, children: [
                _Photo(url: _listing.photoUrl),
                DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [Colors.black.withValues(alpha: 0.5), Colors.transparent, theme.scaffoldBackgroundColor],
                      stops: const [0, 0.5, 1],
                    ),
                  ),
                ),
              ]),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(_listing.title, style: theme.textTheme.headlineSmall),
                  const SizedBox(height: 8),
                  Wrap(spacing: 8, runSpacing: 8, children: [
                    _Tag(text: badge.label, color: badgeColor),
                    _Tag(text: Strings.reliablePercent((_listing.reliabilityScore * 100).round()), icon: Icons.bolt),
                    if (_listing.services.offersCharging && _listing.socketType != 'NONE')
                      _Tag(text: _listing.socketType, icon: Icons.electrical_services),
                  ]),
                  if (_listing.address.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Icon(Icons.place_outlined, size: 20, color: scheme.onSurfaceVariant),
                      const SizedBox(width: 6),
                      Expanded(child: Text(_listing.address, style: muted)),
                    ]),
                  ],
                  if (_listing.landmark != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Row(children: [
                        Icon(Icons.assistant_direction_outlined, size: 20, color: scheme.onSurfaceVariant),
                        const SizedBox(width: 6),
                        Expanded(child: Text(_listing.landmark!, style: muted)),
                      ]),
                    ),
                  const SizedBox(height: 16),
                  Card(
                    margin: EdgeInsets.zero,
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(Strings.pricesTitle, style: theme.textTheme.labelLarge?.copyWith(color: scheme.onSurfaceVariant)),
                        const SizedBox(height: 10),
                        Row(children: [
                          Container(
                            width: 44,
                            height: 44,
                            decoration: BoxDecoration(color: scheme.primaryContainer, borderRadius: BorderRadius.circular(12)),
                            child: Icon(serviceIcon(_listing.services), size: 24, color: scheme.primary),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Text(ratesText(_listing), style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
                          ),
                        ]),
                      ]),
                    ),
                  ),
                  if (_listing.safetyConfirmed) ...[
                    const SizedBox(height: 12),
                    Row(children: [
                      Icon(Icons.verified_user_outlined, color: scheme.primary),
                      const SizedBox(width: 8),
                      const Expanded(child: Text(Strings.hostConfirmedSafety)),
                    ]),
                  ],
                  if (!_bookable) ...[
                    const SizedBox(height: 12),
                    Text(Strings.notTakingBookings, style: TextStyle(color: scheme.error, fontWeight: FontWeight.w600)),
                  ],
                  const SizedBox(height: 12),
                  if (_own)
                    const Text(Strings.yourOwnPlace)
                  else
                    TextButton.icon(
                      key: const Key('report-button'),
                      onPressed: _report,
                      icon: const Icon(Icons.flag_outlined),
                      label: const Text(Strings.reportButton),
                    ),
                  const SizedBox(height: 8),
                  Text(Strings.recentReports, style: theme.textTheme.titleMedium),
                ],
              ),
            ),
          ),
          SliverList.list(children: [
            if (_error != null)
              Padding(padding: const EdgeInsets.fromLTRB(20, 4, 20, 0), child: Text(_error!, style: TextStyle(color: scheme.error))),
            if (_reports.isEmpty && _error == null)
              Padding(padding: const EdgeInsets.fromLTRB(20, 4, 20, 0), child: Text(Strings.noReports, style: muted))
            else
              for (final r in _reports)
                ListTile(
                  contentPadding: const EdgeInsets.symmetric(horizontal: 20),
                  leading: Icon(Icons.chat_bubble_outline, color: scheme.onSurfaceVariant),
                  title: Text(reportLabel(r.type)),
                  subtitle: r.comment == null ? null : Text(r.comment!),
                  trailing: Text(DateFormat('d MMM').format(r.createdAt.toLocal())),
                ),
            const SizedBox(height: 24),
          ]),
        ],
      ),
      bottomNavigationBar: _own
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                child: Row(children: [
                  if (widget.onNavigate != null) ...[
                    OutlinedButton.icon(
                      key: const Key('navigate'),
                      onPressed: widget.onNavigate,
                      icon: const Icon(Icons.navigation_outlined),
                      label: const Text(Strings.navigate),
                    ),
                    const SizedBox(width: 10),
                  ],
                  Expanded(
                    child: FilledButton(
                      key: const Key('book-button'),
                      onPressed: _bookable ? _openBooking : null,
                      child: const Text(Strings.bookButton),
                    ),
                  ),
                ]),
              ),
            ),
    );
  }
}

class _Tag extends StatelessWidget {
  const _Tag({required this.text, this.icon, this.color});

  final String text;
  final IconData? icon;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final fg = color ?? theme.colorScheme.onSurfaceVariant;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: color?.withValues(alpha: 0.12) ?? theme.colorScheme.surfaceContainer,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[Icon(icon, size: 14, color: fg), const SizedBox(width: 4)],
        Text(text, style: theme.textTheme.labelMedium?.copyWith(color: fg, fontWeight: FontWeight.w700)),
      ]),
    );
  }
}

class _Photo extends StatelessWidget {
  const _Photo({required this.url});

  final String? url;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final placeholder = Container(
      decoration: BoxDecoration(
        gradient: LinearGradient(colors: [scheme.primaryContainer, scheme.surfaceContainerHigh], begin: Alignment.topLeft, end: Alignment.bottomRight),
      ),
      child: Center(child: Icon(Icons.electrical_services, size: 80, color: scheme.onPrimaryContainer.withValues(alpha: 0.5))),
    );
    if (url == null) return placeholder;
    return Image.network(url!, fit: BoxFit.cover, errorBuilder: (_, _, _) => placeholder);
  }
}
