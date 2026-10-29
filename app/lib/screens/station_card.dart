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
    final badge = badgeStyle(listing.verificationBadge);
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(child: Text(listing.title, style: theme.textTheme.titleMedium)),
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: badge.color.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: badge.color),
                    ),
                    child: Text(badge.label, style: theme.textTheme.labelSmall?.copyWith(color: badge.color)),
                  ),
                ],
              ),
              if (listing.address.isNotEmpty) ...[
                const SizedBox(height: 4),
                Text(listing.address, style: theme.textTheme.bodySmall),
              ],
              const SizedBox(height: 8),
              Row(children: [
                Icon(serviceIcon(listing.services), size: 24, color: theme.colorScheme.primary),
                const SizedBox(width: 8),
                Expanded(child: Text(ratesText(listing), style: theme.textTheme.bodyLarge)),
              ]),
              const SizedBox(height: 6),
              Row(
                children: [
                  if (listing.distanceKm != null) ...[
                    Text(Strings.kmAway(listing.distanceKm!), style: theme.textTheme.bodySmall),
                    const SizedBox(width: 12),
                  ],
                  Text(Strings.reliablePercent((listing.reliabilityScore * 100).round()), style: theme.textTheme.bodySmall),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
