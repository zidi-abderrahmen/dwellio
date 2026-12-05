import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/theme.dart';
import '../../models/property_models.dart';

class PropertyFilterSheet extends StatefulWidget {
  const PropertyFilterSheet({super.key, required this.initialFilters});

  final PropertyFilters initialFilters;

  @override
  State<PropertyFilterSheet> createState() => _PropertyFilterSheetState();
}

class _PropertyFilterSheetState extends State<PropertyFilterSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _cityController;
  late final TextEditingController _minPriceController;
  late final TextEditingController _maxPriceController;
  late PropertyType? _propertyType;
  late ListingType? _listingType;
  String? _rangeError;

  @override
  void initState() {
    super.initState();
    _cityController = TextEditingController(
      text: widget.initialFilters.city ?? '',
    );
    _minPriceController = TextEditingController(
      text: widget.initialFilters.minPrice?.toString() ?? '',
    );
    _maxPriceController = TextEditingController(
      text: widget.initialFilters.maxPrice?.toString() ?? '',
    );
    _propertyType = widget.initialFilters.propertyType;
    _listingType = widget.initialFilters.listingType;
  }

  @override
  void dispose() {
    _cityController.dispose();
    _minPriceController.dispose();
    _maxPriceController.dispose();
    super.dispose();
  }

  String? _validatePrice(String? value) {
    final text = value?.trim() ?? '';
    if (text.isEmpty) return null;

    final price = double.tryParse(text);
    if (price == null || !price.isFinite || price < 0) {
      return 'Enter a valid non-negative price.';
    }

    return null;
  }

  double? _parsePrice(String value) {
    final trimmedValue = value.trim();
    return trimmedValue.isEmpty ? null : double.parse(trimmedValue);
  }

  void _applyFilters() {
    if (!_formKey.currentState!.validate()) return;

    final minPrice = _parsePrice(_minPriceController.text);
    final maxPrice = _parsePrice(_maxPriceController.text);
    if (minPrice != null && maxPrice != null && minPrice > maxPrice) {
      setState(() {
        _rangeError = 'Minimum price cannot exceed maximum price.';
      });
      return;
    }

    Navigator.of(context).pop(
      PropertyFilters(
        city: _cityController.text.trim().isEmpty
            ? null
            : _cityController.text.trim(),
        minPrice: minPrice,
        maxPrice: maxPrice,
        propertyType: _propertyType,
        listingType: _listingType,
      ),
    );
  }

  void _resetFilters() {
    Navigator.of(context).pop(const PropertyFilters());
  }

  InputDecoration _decoration(
    String label, {
    String? hintText,
    Widget? prefixIcon,
    String? suffixText,
  }) {
    return InputDecoration(
      labelText: label,
      hintText: hintText,
      prefixIcon: prefixIcon,
      suffixText: suffixText,
      filled: true,
      fillColor: AppColors.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: AppColors.outline),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: AppColors.primary, width: 1.5),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    final maxSheetHeight = MediaQuery.sizeOf(context).height * 0.92;

    return AnimatedPadding(
      duration: const Duration(milliseconds: 180),
      curve: Curves.easeOut,
      padding: EdgeInsets.only(bottom: bottomInset),
      child: SafeArea(
        top: false,
        bottom: false,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: maxSheetHeight),
          child: Material(
            color: AppColors.background,
            child: Column(
              mainAxisSize: MainAxisSize.max,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 12, 12, 12),
                  child: Column(
                    children: [
                      Center(
                        child: Container(
                          width: 36,
                          height: 4,
                          decoration: BoxDecoration(
                            color: AppColors.outline,
                            borderRadius: BorderRadius.circular(99),
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),
                      Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Filters',
                                  style: Theme.of(context).textTheme.titleLarge
                                      ?.copyWith(
                                        color: AppColors.onBackground,
                                        fontWeight: FontWeight.w700,
                                      ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  'Fine-tune your property search',
                                  style: Theme.of(context).textTheme.bodySmall
                                      ?.copyWith(color: AppColors.secondary),
                                ),
                              ],
                            ),
                          ),
                          TextButton(
                            onPressed: _resetFilters,
                            child: const Text('Reset'),
                          ),
                          IconButton(
                            tooltip: 'Close filters',
                            onPressed: () => Navigator.of(context).pop(),
                            icon: const Icon(Icons.close),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                Flexible(
                  child: Form(
                    key: _formKey,
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          _buildSectionHeading(
                            'Location',
                            'Search within a city',
                          ),
                          const SizedBox(height: 10),
                          TextFormField(
                            controller: _cityController,
                            textInputAction: TextInputAction.next,
                            onChanged: (_) => setState(() {}),
                            decoration:
                                _decoration(
                                  'City',
                                  hintText: 'e.g. Tunis',
                                  prefixIcon: const Icon(Icons.search),
                                ).copyWith(
                                  suffixIcon: _cityController.text.isEmpty
                                      ? null
                                      : IconButton(
                                          tooltip: 'Clear city',
                                          onPressed: () {
                                            _cityController.clear();
                                            setState(() {});
                                          },
                                          icon: const Icon(Icons.close),
                                        ),
                                ),
                          ),
                          const SizedBox(height: 24),
                          _buildSectionHeading(
                            'Looking for',
                            'Choose a transaction type',
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              _listingTypeChip(null, 'Any'),
                              for (final type in ListingType.values)
                                _listingTypeChip(type, _listingTypeLabel(type)),
                            ],
                          ),
                          const SizedBox(height: 24),
                          _buildSectionHeading(
                            'Property type',
                            'Choose one property type',
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              _propertyTypeChip(null, 'Any type'),
                              for (final type in PropertyType.values)
                                _propertyTypeChip(
                                  type,
                                  _propertyTypeLabel(type),
                                ),
                            ],
                          ),
                          const SizedBox(height: 24),
                          _buildSectionHeading(
                            'Price range',
                            'Enter a minimum, maximum, or both',
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: TextFormField(
                                  controller: _minPriceController,
                                  keyboardType:
                                      const TextInputType.numberWithOptions(
                                        decimal: true,
                                      ),
                                  inputFormatters: [
                                    FilteringTextInputFormatter.allow(
                                      RegExp(r'[0-9.]'),
                                    ),
                                  ],
                                  validator: _validatePrice,
                                  onChanged: (_) {
                                    if (_rangeError != null) {
                                      setState(() => _rangeError = null);
                                    }
                                  },
                                  decoration: _decoration(
                                    'Minimum',
                                    hintText: 'No minimum',
                                    suffixText: 'TND',
                                  ),
                                ),
                              ),
                              const Padding(
                                padding: EdgeInsets.symmetric(horizontal: 10),
                                child: Icon(
                                  Icons.remove,
                                  color: AppColors.secondary,
                                ),
                              ),
                              Expanded(
                                child: TextFormField(
                                  controller: _maxPriceController,
                                  keyboardType:
                                      const TextInputType.numberWithOptions(
                                        decimal: true,
                                      ),
                                  inputFormatters: [
                                    FilteringTextInputFormatter.allow(
                                      RegExp(r'[0-9.]'),
                                    ),
                                  ],
                                  validator: _validatePrice,
                                  onChanged: (_) {
                                    if (_rangeError != null) {
                                      setState(() => _rangeError = null);
                                    }
                                  },
                                  decoration: _decoration(
                                    'Maximum',
                                    hintText: 'No maximum',
                                    suffixText: 'TND',
                                  ),
                                ),
                              ),
                            ],
                          ),
                          if (_rangeError != null) ...[
                            const SizedBox(height: 8),
                            Semantics(
                              liveRegion: true,
                              child: Text(
                                _rangeError!,
                                style: const TextStyle(
                                  color: AppColors.error,
                                  fontSize: 12,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
                const Divider(height: 1),
                SafeArea(
                  top: false,
                  minimum: const EdgeInsets.fromLTRB(20, 12, 20, 16),
                  child: SizedBox(
                    width: double.infinity,
                    height: 52,
                    child: FilledButton.icon(
                      onPressed: _applyFilters,
                      icon: const Icon(Icons.search),
                      label: const Text('Show results'),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildSectionHeading(String title, String subtitle) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(title, style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 2),
        Text(
          subtitle,
          style: Theme.of(context).textTheme.bodySmall
              ?.copyWith(color: AppColors.secondary),
        ),
      ],
    );
  }

  Widget _listingTypeChip(ListingType? type, String label) {
    return ChoiceChip(
      label: Text(label),
      selected: _listingType == type,
      onSelected: (_) => setState(() => _listingType = type),
      showCheckmark: false,
    );
  }

  Widget _propertyTypeChip(PropertyType? type, String label) {
    return ChoiceChip(
      label: Text(label),
      selected: _propertyType == type,
      onSelected: (_) => setState(() => _propertyType = type),
      showCheckmark: false,
    );
  }

  String _propertyTypeLabel(PropertyType type) {
    return switch (type) {
      PropertyType.apartment => 'Apartment',
      PropertyType.house => 'House',
      PropertyType.villa => 'Villa',
      PropertyType.land => 'Land',
      PropertyType.office => 'Office',
      PropertyType.shop => 'Shop',
    };
  }

  String _listingTypeLabel(ListingType type) {
    return switch (type) {
      ListingType.sale => 'Buy',
      ListingType.rent => 'Rent',
    };
  }
}
