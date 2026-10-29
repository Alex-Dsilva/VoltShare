import 'package:amppark/util/upi.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('builds the UPI payment link', () {
    expect(
      upiUri(vpa: 'ganesh@okaxis', name: 'Sri Ganesh Dhaba', amountPaise: 6000, note: 'AMPPARK-abc123'),
      'upi://pay?pa=ganesh@okaxis&pn=Sri%20Ganesh%20Dhaba&am=60.00&cu=INR&tn=AMPPARK-abc123',
    );
  });

  test('formats the amount from whole paise without rounding errors', () {
    String am(int paise) => Uri.parse(upiUri(vpa: 'a@b', name: 'n', amountPaise: paise, note: 'x')).queryParameters['am']!;
    expect(am(1667), '16.67');
    expect(am(5), '0.05');
    expect(am(100000), '1000.00');
    expect(am(1005), '10.05');
  });

  test('has neither a merchant code nor a transaction reference', () {
    final link = upiUri(vpa: 'a@b', name: 'n', amountPaise: 100, note: 'x');
    expect(link, isNot(contains('mc=')));
    expect(link, isNot(contains('tr=')));
  });

  test('encodes a name with special characters', () {
    final link = upiUri(vpa: 'a@b', name: 'Raj & Sons', amountPaise: 100, note: 'x');
    expect(Uri.parse(link).queryParameters['pn'], 'Raj & Sons');
  });
}
