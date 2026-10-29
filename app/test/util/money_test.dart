import 'package:amppark/util/money.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('rupees formats paise with two decimals', () {
    expect(rupees(4000), '₹40.00');
    expect(rupees(1667), '₹16.67');
    expect(rupees(0), '₹0.00');
  });

  test('rupees groups lakhs the Indian way', () {
    expect(rupees(12345600), '₹1,23,456.00');
  });
}
