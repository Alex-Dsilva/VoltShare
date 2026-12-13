import 'package:amppark/util/badge_style.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('badgeStyle maps each badge to its label and emphasis', () {
    final verified = badgeStyle('COMMUNITY_VERIFIED');
    final active = badgeStyle('HOST_ACTIVE');
    final unverified = badgeStyle('UNVERIFIED_PUBLIC');
    expect(verified.label, 'Community verified');
    expect(active.label, 'Host active');
    expect(unverified.label, 'Unverified');
    expect([verified.strong, active.strong, unverified.strong], [true, true, false], reason: 'earned trust uses the accent; unverified stays muted');
  });

  test('an unknown badge is treated as unverified', () {
    expect(badgeStyle('SOMETHING_NEW').label, 'Unverified');
  });
}
