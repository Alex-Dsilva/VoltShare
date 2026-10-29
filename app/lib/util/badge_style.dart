import 'package:flutter/material.dart';

class BadgeStyle {
  const BadgeStyle(this.label, this.color);

  final String label;
  final Color color;
}

/// How a station's trust badge looks. The label always carries the meaning, colour only reinforces it.
BadgeStyle badgeStyle(String verificationBadge) => switch (verificationBadge) {
      'COMMUNITY_VERIFIED' => const BadgeStyle('Community verified', Color(0xFF2E7D32)),
      'HOST_ACTIVE' => const BadgeStyle('Host active', Color(0xFFB26A00)),
      _ => const BadgeStyle('Unverified', Color(0xFF616161)),
    };
