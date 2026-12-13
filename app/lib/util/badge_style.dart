class BadgeStyle {
  const BadgeStyle(this.label, {this.strong = false});

  final String label;
  /// Earned trust: drawn in the accent colour; otherwise muted.
  final bool strong;
}

/// How a station's trust badge looks. The label always carries the meaning, colour only reinforces it.
BadgeStyle badgeStyle(String verificationBadge) => switch (verificationBadge) {
      'COMMUNITY_VERIFIED' => const BadgeStyle('Community verified', strong: true),
      'HOST_ACTIVE' => const BadgeStyle('Host active', strong: true),
      _ => const BadgeStyle('Unverified'),
    };
