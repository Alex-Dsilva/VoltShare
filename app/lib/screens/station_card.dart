import 'package:flutter/material.dart';

import '../api/models.dart';
import '../strings.dart';
import '../util/badge_style.dart';
import '../util/money.dart';
import '../util/service_icons.dart';

/// "₹35.00/hr charging + ₹25.00/hr parking · ₹250.00 overnight pass", leaving out what the place does not offer.
String ratesText(Listing l) {
  final hourly = [
    if (l.services.offersCharging && l.chargingPaise > 0) Strings.chargingRate(rupees(l.chargingPaise)),
    if (l.services.offersParking && l.parkingPaise > 0) Strings.parkingRate(rupees(l.parkingPaise)),
  ].join(' + ');
  return l.overnightPaise > 0 ? '$hourly · ${Strings.overnightRate(rupees(l.overnightPaise))}' : hourly;
}

class StationCard extends StatelessWidget {
  const StationCard({super.key, required this.listing, this.onTap});

  final Listing listing;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final badge = badgeStyle(listing.verificationBadge);
    final muted = theme.textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant);
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 7),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 14),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(color: scheme.primaryContainer, borderRadius: BorderRadius.circular(14)),
                    child: Icon(serviceIcon(listing.services), size: 26, color: scheme.primary),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(listing.title, style: theme.textTheme.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis),
                        if (listing.address.isNotEmpty) ...[
                          const SizedBox(height: 2),
                          Text(listing.address, style: muted, maxLines: 2, overflow: TextOverflow.ellipsis),
                        ],
                        const SizedBox(height: 6),
                        _Status(open: listing.available),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            Divider(height: 1, indent: 16, endIndent: 16, color: scheme.outlineVariant),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(ratesText(listing), style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800)),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      _Pill(color: badge.strong ? scheme.primary : null, icon: badge.strong ? Icons.verified_outlined : null, child: Text(badge.label)),
                      if (listing.distanceKm != null)
                        _Pill(icon: Icons.near_me_outlined, child: Text(Strings.kmAway(listing.distanceKm!))),
                      _Pill(icon: Icons.bolt, child: Text(Strings.reliablePercent((listing.reliabilityScore * 100).round()))),
                    ],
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

/// Live status, the first thing a driver checks: a coloured dot and a word.
class _Status extends StatelessWidget {
  const _Status({required this.open});

  final bool open;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = open ? theme.colorScheme.primary : theme.colorScheme.onSurfaceVariant;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      Container(width: 8, height: 8, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
      const SizedBox(width: 6),
      Text(open ? Strings.statusOpen : Strings.statusClosed,
          style: theme.textTheme.labelMedium?.copyWith(color: color, fontWeight: FontWeight.w700)),
    ]);
  }
}

/// A small rounded tag. With [color] it is tinted (a trust badge); otherwise neutral.
class _Pill extends StatelessWidget {
  const _Pill({required this.child, this.icon, this.color});

  final Widget child;
  final IconData? icon;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tint = color;
    final fg = tint ?? theme.colorScheme.onSurfaceVariant;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: tint?.withValues(alpha: 0.12) ?? theme.colorScheme.surfaceContainer,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[Icon(icon, size: 14, color: fg), const SizedBox(width: 4)],
        DefaultTextStyle.merge(style: theme.textTheme.labelMedium?.copyWith(color: fg, fontWeight: FontWeight.w700), child: child),
      ]),
    );
  }
}
