import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/router.dart';
import '../../core/theme.dart';
import '../../models/property_models.dart' as property_models;
import '../../providers/auth_providers.dart';
import '../../providers/favorite_providers.dart';

enum _ListingFilter { all, sale, rent }

enum _FavoriteSort {
  recentlySaved,
  priceLowToHigh,
  priceHighToLow,
  newestListing,
}

class FavoritesScreen extends ConsumerStatefulWidget {
  const FavoritesScreen({super.key});

  @override
  ConsumerState<FavoritesScreen> createState() => _FavoritesScreenState();
}

class _FavoritesScreenState extends ConsumerState<FavoritesScreen> {
  List<property_models.PropertyWithRelations> _properties = [];
  final Set<String> _removingIds = {};
  final Set<String> _comparisonIds = {};

  bool _loading = true;
  bool _hasLoadedOnce = false;
  bool _refreshing = false;
  bool _comparisonMode = false;
  String? _error;
  String? _propertyTypeFilter;
  _ListingFilter _listingFilter = _ListingFilter.all;
  _FavoriteSort _sort = _FavoriteSort.recentlySaved;

  @override
  void initState() {
    super.initState();
    _loadFavorites();
  }

  Future<void> _loadFavorites() async {
    final showInitialLoading = !_hasLoadedOnce;
    if (mounted) {
      setState(() {
        _loading = showInitialLoading;
        _refreshing = !showInitialLoading;
        if (showInitialLoading) _error = null;
      });
    }

    try {
      final properties = await ref
          .read(favoriteServiceProvider)
          .getFavoriteProperties();
      if (!mounted) return;

      setState(() {
        _properties = properties;
        _loading = false;
        _hasLoadedOnce = true;
        _refreshing = false;
        _error = null;
        _comparisonIds.removeWhere(
          (id) => !properties.any((property) => property.id == id),
        );
      });
    } catch (error) {
      if (!mounted) return;

      setState(() {
        _loading = false;
        _hasLoadedOnce = true;
        _refreshing = false;
        if (_properties.isEmpty) {
          _error = _errorMessage(error);
        }
      });
      if (_properties.isNotEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Could not refresh saved homes: ${_errorMessage(error)}',
            ),
          ),
        );
      }
    }
  }

  String _errorMessage(Object error) {
    final message = error.toString();
    return message.startsWith('Exception:')
        ? message.substring('Exception:'.length).trim()
        : message;
  }

  Future<void> _removeFavorite(String id) async {
    final notifier = ref.read(favoritePropertyIdsProvider.notifier);
    final index = _properties.indexWhere((property) => property.id == id);
    if (index < 0 || _removingIds.contains(id)) return;
    final removed = _properties[index];

    setState(() {
      _removingIds.add(id);
      _properties.removeAt(index);
      _comparisonIds.remove(id);
    });

    try {
      await notifier.remove(id);
      if (!mounted) return;
      setState(() => _removingIds.remove(id));
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Removed from saved homes')));
    } catch (error) {
      if (!mounted) return;

      setState(() {
        _removingIds.remove(id);
        _properties.insert(index.clamp(0, _properties.length), removed);
      });

      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(_errorMessage(error))));
    }
  }

  List<property_models.PropertyWithRelations> get _visibleProperties {
    final properties = _properties.where((property) {
      final matchesListingType = switch (_listingFilter) {
        _ListingFilter.all => true,
        _ListingFilter.sale => property.listingType == 'sale',
        _ListingFilter.rent => property.listingType == 'rent',
      };
      return matchesListingType &&
          (_propertyTypeFilter == null ||
              property.propertyType == _propertyTypeFilter);
    }).toList();

    switch (_sort) {
      case _FavoriteSort.recentlySaved:
        break;
      case _FavoriteSort.priceLowToHigh:
        properties.sort((first, second) => first.price.compareTo(second.price));
      case _FavoriteSort.priceHighToLow:
        properties.sort((first, second) => second.price.compareTo(first.price));
      case _FavoriteSort.newestListing:
        properties.sort((first, second) {
          final firstDate = DateTime.tryParse(first.createdAt) ?? DateTime(0);
          final secondDate = DateTime.tryParse(second.createdAt) ?? DateTime(0);
          return secondDate.compareTo(firstDate);
        });
    }
    return properties;
  }

  void _startComparison() {
    setState(() {
      _comparisonMode = true;
      _comparisonIds.clear();
    });
  }

  void _exitComparison() {
    setState(() {
      _comparisonMode = false;
      _comparisonIds.clear();
    });
  }

  void _toggleComparison(String propertyId) {
    if (_comparisonIds.contains(propertyId)) {
      setState(() => _comparisonIds.remove(propertyId));
      return;
    }
    if (_comparisonIds.length >= 3) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Compare up to 3 homes at a time.')),
      );
      return;
    }
    setState(() => _comparisonIds.add(propertyId));
  }

  Future<void> _showComparison() async {
    final properties = _properties
        .where((property) => _comparisonIds.contains(property.id))
        .toList();
    if (properties.length < 2) return;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      builder: (context) => _ComparisonSheet(properties: properties),
    );
  }

  Future<void> _showPropertyTypeFilter() async {
    var selectedType = _propertyTypeFilter ?? '__all__';
    final result = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (context) => StatefulBuilder(
        builder: (context, setSheetState) {
          final types = [
            ('__all__', 'All property types'),
            ('apartment', 'Apartment'),
            ('house', 'House'),
            ('villa', 'Villa'),
            ('land', 'Land'),
            ('office', 'Office'),
            ('shop', 'Shop'),
          ];
          return SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Property type',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final (value, label) in types)
                        ChoiceChip(
                          label: Text(label),
                          selected: selectedType == value,
                          onSelected: (_) =>
                              setSheetState(() => selectedType = value),
                        ),
                    ],
                  ),
                  const SizedBox(height: 20),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: () => Navigator.pop(context, selectedType),
                      child: const Text('Apply filter'),
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );

    if (result == null || !mounted) return;
    setState(() {
      _propertyTypeFilter = result == '__all__' ? null : result;
    });
  }

  Widget _buildLoadingState() {
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
      children: [
        const _LoadingBar(width: 150, height: 18),
        const SizedBox(height: 20),
        for (var index = 0; index < 3; index++) ...[
          Container(
            margin: const EdgeInsets.only(bottom: 16),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: AppColors.outlineVariant),
            ),
            child: Column(
              children: [
                _LoadingBar(
                  width: double.infinity,
                  height: 190,
                  borderRadius: const BorderRadius.vertical(
                    top: Radius.circular(22),
                  ),
                ),
                const Padding(
                  padding: EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _LoadingBar(width: 130, height: 20),
                      SizedBox(height: 10),
                      _LoadingBar(width: 190, height: 14),
                      SizedBox(height: 16),
                      _LoadingBar(width: double.infinity, height: 14),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildErrorState() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.cloud_off_outlined,
              size: 44,
              color: AppColors.secondary,
            ),
            const SizedBox(height: 16),
            Text(
              'Saved homes could not be loaded',
              style: Theme.of(context).textTheme.titleMedium,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
            Text(
              _error ?? 'Please try again.',
              style: Theme.of(context).textTheme.bodyMedium
                  ?.copyWith(color: AppColors.secondary),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 18),
            OutlinedButton.icon(
              onPressed: _loadFavorites,
              icon: const Icon(Icons.refresh_rounded),
              label: const Text('Try again'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildPullToRefreshState(Widget child) {
    return LayoutBuilder(
      builder: (context, constraints) => RefreshIndicator(
        onRefresh: _loadFavorites,
        color: AppColors.primary,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            SizedBox(
              height: constraints.maxHeight,
              child: Column(
                children: [
                  if (_refreshing)
                    const LinearProgressIndicator(
                      minHeight: 2,
                      color: AppColors.primary,
                      backgroundColor: AppColors.surfaceVariant,
                    ),
                  Expanded(child: child),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildEmptyState() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 76,
              height: 76,
              decoration: BoxDecoration(
                color: AppColors.surfaceVariant,
                borderRadius: BorderRadius.circular(26),
              ),
              child: const Icon(
                Icons.favorite_border_rounded,
                size: 36,
                color: AppColors.primary,
              ),
            ),
            const SizedBox(height: 20),
            Text(
              'Your shortlist starts here',
              style: Theme.of(context).textTheme.titleLarge
                  ?.copyWith(fontWeight: FontWeight.w700),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
            Text(
              'Save homes you love to revisit them and compare your options.',
              style: Theme.of(context).textTheme.bodyMedium
                  ?.copyWith(color: AppColors.secondary),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 20),
            FilledButton.icon(
              onPressed: () => context.go(AppRoutes.home),
              icon: const Icon(Icons.search_rounded),
              label: const Text('Explore homes'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFilterEmptyState() {
    return SizedBox(
      height: 300,
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.filter_alt_off_outlined,
              size: 36,
              color: AppColors.secondary,
            ),
            const SizedBox(height: 12),
            Text(
              'No homes match these filters',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 8),
            TextButton(
              onPressed: () => setState(() {
                _listingFilter = _ListingFilter.all;
                _propertyTypeFilter = null;
              }),
              child: const Text('Clear filters'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTopControls(
    List<property_models.PropertyWithRelations> visible,
  ) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  '${_properties.length} ${_properties.length == 1 ? 'home' : 'homes'} saved',
                  style: Theme.of(context).textTheme.bodyMedium
                      ?.copyWith(color: AppColors.secondary),
                ),
              ),
              if (_comparisonMode)
                Row(
                  children: [
                    const Icon(
                      Icons.checklist_rounded,
                      size: 18,
                      color: AppColors.primary,
                    ),
                    const SizedBox(width: 6),
                    Text(
                      'Select homes',
                      style: Theme.of(context).textTheme.labelLarge
                          ?.copyWith(color: AppColors.primary),
                    ),
                  ],
                ),
            ],
          ),
        ),
        SizedBox(
          height: 44,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 20),
            children: [
              _buildListingChip(_ListingFilter.all, 'All homes'),
              _buildListingChip(_ListingFilter.sale, 'For sale'),
              _buildListingChip(_ListingFilter.rent, 'For rent'),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
          child: Row(
            children: [
              Expanded(child: _buildSortMenu()),
              const SizedBox(width: 10),
              OutlinedButton.icon(
                onPressed: _showPropertyTypeFilter,
                icon: Icon(
                  _propertyTypeFilter == null
                      ? Icons.tune_rounded
                      : Icons.filter_alt_rounded,
                  size: 18,
                ),
                label: Text(
                  _propertyTypeFilter == null
                      ? 'Type'
                      : _propertyTypeLabel(_propertyTypeFilter!),
                ),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size(0, 44),
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  foregroundColor: AppColors.primary,
                  side: const BorderSide(color: AppColors.outline),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
              ),
            ],
          ),
        ),
        if (_comparisonMode)
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
            child: Text(
              'Select 2–3 homes to compare. Your saved list will stay unchanged.',
              style: Theme.of(context).textTheme.bodySmall
                  ?.copyWith(color: AppColors.secondary),
            ),
          ),
        if (visible.isNotEmpty && _sort != _FavoriteSort.recentlySaved)
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
            child: Text(
              '${visible.length} ${visible.length == 1 ? 'home' : 'homes'} shown',
              style: Theme.of(context).textTheme.bodySmall
                  ?.copyWith(color: AppColors.secondary),
            ),
          ),
      ],
    );
  }

  Widget _buildListingChip(_ListingFilter filter, String label) {
    final selected = _listingFilter == filter;
    return Padding(
      padding: const EdgeInsetsDirectional.only(end: 8),
      child: ChoiceChip(
        label: Text(label),
        selected: selected,
        onSelected: (_) => setState(() => _listingFilter = filter),
        showCheckmark: false,
        selectedColor: AppColors.primary,
        backgroundColor: AppColors.surface,
        side: BorderSide(
          color: selected ? AppColors.primary : AppColors.outlineVariant,
        ),
        labelStyle: Theme.of(context).textTheme.labelLarge?.copyWith(
          color: selected ? AppColors.onPrimary : AppColors.onSurface,
        ),
      ),
    );
  }

  Widget _buildSortMenu() {
    return PopupMenuButton<_FavoriteSort>(
      tooltip: 'Sort saved homes',
      onSelected: (sort) => setState(() => _sort = sort),
      itemBuilder: (context) => [
        _sortMenuItem(_FavoriteSort.recentlySaved, 'Recently saved'),
        _sortMenuItem(_FavoriteSort.priceLowToHigh, 'Price: low to high'),
        _sortMenuItem(_FavoriteSort.priceHighToLow, 'Price: high to low'),
        _sortMenuItem(_FavoriteSort.newestListing, 'Newest listing'),
      ],
      child: Container(
        height: 44,
        padding: const EdgeInsets.symmetric(horizontal: 12),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppColors.outline),
        ),
        child: Row(
          children: [
            const Icon(Icons.swap_vert_rounded, size: 19),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                _sortLabel(_sort),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: Theme.of(context).textTheme.labelLarge,
              ),
            ),
            const Icon(Icons.expand_more_rounded, size: 20),
          ],
        ),
      ),
    );
  }

  PopupMenuItem<_FavoriteSort> _sortMenuItem(
    _FavoriteSort value,
    String label,
  ) {
    return PopupMenuItem(
      value: value,
      child: Row(
        children: [
          Expanded(child: Text(label)),
          if (_sort == value)
            const Icon(Icons.check_rounded, color: AppColors.primary, size: 19),
        ],
      ),
    );
  }

  String _sortLabel(_FavoriteSort sort) {
    return switch (sort) {
      _FavoriteSort.recentlySaved => 'Recently saved',
      _FavoriteSort.priceLowToHigh => 'Price: low to high',
      _FavoriteSort.priceHighToLow => 'Price: high to low',
      _FavoriteSort.newestListing => 'Newest listing',
    };
  }

  Widget _buildPropertyCard(property_models.PropertyWithRelations property) {
    final imageUrl = property.propertyImages.isNotEmpty
        ? property.propertyImages.first.imageUrl
        : null;
    final selected = _comparisonIds.contains(property.id);
    final removing = _removingIds.contains(property.id);
    final roomLabel = property.rooms == null
        ? null
        : '${property.rooms} ${property.rooms == 1 ? 'room' : 'rooms'}';
    final bathroomLabel = property.bathrooms == null
        ? null
        : '${property.bathrooms} ${property.bathrooms == 1 ? 'bath' : 'baths'}';
    final surfaceLabel = property.surfaceM2 == null
        ? null
        : '${_formatNumber(property.surfaceM2!)} m²';
    final facts = <String>[?roomLabel, ?bathroomLabel, ?surfaceLabel];

    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Material(
        color: AppColors.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(22),
          side: const BorderSide(color: AppColors.outlineVariant),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: _comparisonMode
              ? () => _toggleComparison(property.id)
              : () => context.push(
                  AppRoutes.propertyDetailsLocation(property.id),
                ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              AspectRatio(
                aspectRatio: 1.62,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (imageUrl == null)
                      const _PropertyImagePlaceholder()
                    else
                      Image.network(
                        imageUrl,
                        fit: BoxFit.cover,
                        semanticLabel: '${property.title} property photo',
                        errorBuilder: (context, error, stackTrace) =>
                            const _PropertyImagePlaceholder(),
                      ),
                    Positioned.fill(
                      child: IgnorePointer(
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                              colors: [
                                Colors.black.withValues(alpha: 0.30),
                                Colors.transparent,
                                Colors.transparent,
                                Colors.black.withValues(alpha: 0.18),
                              ],
                              stops: const [0, 0.25, 0.65, 1],
                            ),
                          ),
                        ),
                      ),
                    ),
                    Positioned(
                      top: 12,
                      left: 12,
                      child: _ListingStatusPill(status: property.status),
                    ),
                    Positioned(
                      top: 6,
                      right: 6,
                      child: IconButton(
                        tooltip: 'Remove from saved homes',
                        onPressed: removing
                            ? null
                            : () => _removeFavorite(property.id),
                        style: IconButton.styleFrom(
                          backgroundColor: AppColors.surface,
                          foregroundColor: AppColors.favorite,
                        ),
                        icon: removing
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Icon(Icons.favorite_rounded),
                      ),
                    ),
                    if (_comparisonMode)
                      Positioned(
                        bottom: 12,
                        left: 12,
                        child: Semantics(
                          button: true,
                          selected: selected,
                          label: selected
                              ? 'Remove ${property.title} from comparison'
                              : 'Add ${property.title} to comparison',
                          child: Material(
                            color: AppColors.surface,
                            shape: const CircleBorder(),
                            child: InkWell(
                              customBorder: const CircleBorder(),
                              onTap: () => _toggleComparison(property.id),
                              child: SizedBox(
                                width: 44,
                                height: 44,
                                child: Icon(
                                  selected
                                      ? Icons.check_circle_rounded
                                      : Icons.add_circle_outline_rounded,
                                  color: selected
                                      ? AppColors.primary
                                      : AppColors.secondary,
                                  size: 25,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 15, 16, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Text(
                            _formatPrice(property.price, property.listingType),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: Theme.of(context).textTheme.titleLarge
                                ?.copyWith(
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.onSurface,
                                ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          _propertyTypeLabel(property.propertyType),
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: AppColors.secondary),
                        ),
                      ],
                    ),
                    const SizedBox(height: 5),
                    Text(
                      property.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.titleSmall
                          ?.copyWith(fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        const Icon(
                          Icons.location_on_outlined,
                          size: 16,
                          color: AppColors.secondary,
                        ),
                        const SizedBox(width: 4),
                        Expanded(
                          child: Text(
                            property.city,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: Theme.of(context).textTheme.bodySmall
                                ?.copyWith(color: AppColors.secondary),
                          ),
                        ),
                      ],
                    ),
                    if (facts.isNotEmpty) ...[
                      const SizedBox(height: 13),
                      Wrap(
                        spacing: 14,
                        runSpacing: 6,
                        children: [
                          for (final fact in facts)
                            Text(
                              fact,
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(
                                    color: AppColors.onSurfaceVariant,
                                    fontWeight: FontWeight.w500,
                                  ),
                            ),
                        ],
                      ),
                    ],
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        Text(
                          _listingTypeLabel(property.listingType),
                          style: Theme.of(context).textTheme.labelMedium
                              ?.copyWith(color: AppColors.secondary),
                        ),
                        const Spacer(),
                        if (!_comparisonMode) ...[
                          Text(
                            'View home',
                            style: Theme.of(context).textTheme.labelLarge
                                ?.copyWith(color: AppColors.primary),
                          ),
                          const SizedBox(width: 4),
                          const Icon(
                            Icons.arrow_forward_rounded,
                            size: 16,
                            color: AppColors.primary,
                          ),
                        ] else
                          Text(
                            selected ? 'Selected' : 'Tap to compare',
                            style: Theme.of(context).textTheme.labelLarge
                                ?.copyWith(color: AppColors.primary),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildComparisonTray() {
    final count = _comparisonIds.length;
    return Material(
      color: AppColors.surface,
      elevation: 10,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 16, 12),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  '$count of 3 selected',
                  style: Theme.of(context).textTheme.titleSmall
                      ?.copyWith(fontWeight: FontWeight.w700),
                ),
              ),
              FilledButton(
                onPressed: count < 2 ? null : _showComparison,
                child: const Text('Compare homes'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _formatPrice(double price, String listingType) {
    final roundedPrice = price.toStringAsFixed(0);
    final formattedPrice = roundedPrice.replaceAllMapped(
      RegExp(r'\B(?=(\d{3})+(?!\d))'),
      (_) => ' ',
    );
    final suffix = listingType == 'rent' ? ' DT / month' : ' DT';
    return '$formattedPrice$suffix';
  }

  String _formatNumber(num value) {
    return value
        .toStringAsFixed(0)
        .replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ' ');
  }

  String _listingTypeLabel(String value) {
    return value == 'rent' ? 'For rent' : 'For sale';
  }

  String _propertyTypeLabel(String value) {
    return switch (value) {
      'apartment' => 'Apartment',
      'house' => 'House',
      'villa' => 'Villa',
      'land' => 'Land',
      'office' => 'Office',
      'shop' => 'Shop',
      _ => 'Property',
    };
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(favoriteRefreshProvider, (previous, next) {
      if (mounted && previous != next && _removingIds.isEmpty) {
        _loadFavorites();
      }
    });
    ref.listen(sessionProvider, (previous, next) {
      if (previous?.user.id != next?.user.id) {
        if (next != null) {
          _loadFavorites();
        } else if (mounted) {
          setState(() {
            _properties = [];
            _comparisonIds.clear();
            _error = null;
            _loading = false;
            _hasLoadedOnce = true;
          });
        }
      }
    });

    final visibleProperties = _visibleProperties;

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: Text(
          'Saved homes',
          style: Theme.of(context).textTheme.titleLarge
              ?.copyWith(fontWeight: FontWeight.w700),
        ),
        actions: [
          if (_comparisonMode)
            IconButton(
              tooltip: 'Exit comparison selection',
              onPressed: _exitComparison,
              icon: const Icon(Icons.close_rounded),
            )
          else
            IconButton(
              tooltip: 'Compare saved homes',
              onPressed: visibleProperties.length < 2 ? null : _startComparison,
              icon: const Icon(Icons.compare_arrows_rounded),
            ),
          const SizedBox(width: 4),
        ],
      ),
      body: SafeArea(
        child: _loading
            ? _buildLoadingState()
            : _error != null
            ? _buildPullToRefreshState(_buildErrorState())
            : _properties.isEmpty
            ? _buildPullToRefreshState(_buildEmptyState())
            : Column(
                children: [
                  if (_refreshing)
                    const LinearProgressIndicator(
                      minHeight: 2,
                      color: AppColors.primary,
                      backgroundColor: AppColors.surfaceVariant,
                    ),
                  _buildTopControls(visibleProperties),
                  Expanded(
                    child: RefreshIndicator(
                      onRefresh: _loadFavorites,
                      color: AppColors.primary,
                      child: visibleProperties.isEmpty
                          ? ListView(
                              physics: const AlwaysScrollableScrollPhysics(),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 20,
                              ),
                              children: [_buildFilterEmptyState()],
                            )
                          : ListView.builder(
                              physics: const AlwaysScrollableScrollPhysics(),
                              padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                              itemCount: visibleProperties.length,
                              itemBuilder: (context, index) =>
                                  _buildPropertyCard(visibleProperties[index]),
                            ),
                    ),
                  ),
                  if (_comparisonMode) _buildComparisonTray(),
                ],
              ),
      ),
    );
  }
}

class _ComparisonSheet extends StatelessWidget {
  const _ComparisonSheet({required this.properties});

  final List<property_models.PropertyWithRelations> properties;

  @override
  Widget build(BuildContext context) {
    final maxHeight = MediaQuery.sizeOf(context).height * 0.88;

    return Container(
      height: maxHeight,
      decoration: const BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 38,
                  height: 4,
                  decoration: BoxDecoration(
                    color: AppColors.outline,
                    borderRadius: BorderRadius.circular(4),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Compare homes',
                      style: Theme.of(context).textTheme.titleLarge
                          ?.copyWith(fontWeight: FontWeight.w700),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Close comparison',
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ],
              ),
              Text(
                'Compare the details that matter to you.',
                style: Theme.of(context).textTheme.bodySmall
                    ?.copyWith(color: AppColors.secondary),
              ),
              const SizedBox(height: 14),
              Expanded(
                child: SingleChildScrollView(
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        for (final property in properties)
                          _buildPropertyColumn(context, property),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildPropertyColumn(
    BuildContext context,
    property_models.PropertyWithRelations property,
  ) {
    final imageUrl = property.propertyImages.isEmpty
        ? null
        : property.propertyImages.first.imageUrl;
    final details = <(String, String)>[
      ('Type', _propertyTypeLabel(property.propertyType)),
      ('Listing', property.listingType == 'rent' ? 'For rent' : 'For sale'),
      ('Rooms', property.rooms?.toString() ?? 'Not listed'),
      ('Bathrooms', property.bathrooms?.toString() ?? 'Not listed'),
      (
        'Area',
        property.surfaceM2 == null
            ? 'Not listed'
            : '${property.surfaceM2!.toStringAsFixed(0)} m²',
      ),
      ('Location', property.city),
      ('Availability', _statusLabel(property.status)),
    ];

    return Container(
      width: 248,
      margin: const EdgeInsetsDirectional.only(end: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.outlineVariant),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: AspectRatio(
              aspectRatio: 1.6,
              child: imageUrl == null
                  ? const _PropertyImagePlaceholder()
                  : Image.network(
                      imageUrl,
                      fit: BoxFit.cover,
                      errorBuilder: (context, error, stackTrace) =>
                          const _PropertyImagePlaceholder(),
                    ),
            ),
          ),
          const SizedBox(height: 12),
          Text(
            _formatPrice(property.price, property.listingType),
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              color: AppColors.primary,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 5),
          Text(
            property.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: Theme.of(context).textTheme.titleSmall
                ?.copyWith(fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 10),
          for (final (label, value) in details) ...[
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 10),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(
                      label,
                      style: Theme.of(context).textTheme.bodySmall
                          ?.copyWith(color: AppColors.secondary),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text(
                      value,
                      textAlign: TextAlign.end,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AppColors.onSurface,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  String _formatPrice(double price, String listingType) {
    final formatted = price
        .toStringAsFixed(0)
        .replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ' ');
    return listingType == 'rent' ? '$formatted DT / month' : '$formatted DT';
  }

  String _propertyTypeLabel(String value) {
    return switch (value) {
      'apartment' => 'Apartment',
      'house' => 'House',
      'villa' => 'Villa',
      'land' => 'Land',
      'office' => 'Office',
      'shop' => 'Shop',
      _ => 'Property',
    };
  }

  String _statusLabel(String status) {
    return switch (status) {
      'active' => 'Available',
      'sold' => 'Sold',
      'rented' => 'Rented',
      _ => 'Unavailable',
    };
  }
}

class _ListingStatusPill extends StatelessWidget {
  const _ListingStatusPill({required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final isActive = status == 'active';
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: AppColors.surface.withValues(alpha: 0.96),
        borderRadius: BorderRadius.circular(30),
      ),
      child: Text(
        switch (status) {
          'active' => 'Available',
          'sold' => 'Sold',
          'rented' => 'Rented',
          _ => 'Unavailable',
        },
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
          color: isActive ? AppColors.success : AppColors.secondary,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}

class _PropertyImagePlaceholder extends StatelessWidget {
  const _PropertyImagePlaceholder();

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: AppColors.surfaceVariant,
      child: Center(
        child: Icon(
          Icons.home_work_outlined,
          size: 42,
          color: AppColors.secondary.withValues(alpha: 0.7),
        ),
      ),
    );
  }
}

class _LoadingBar extends StatelessWidget {
  const _LoadingBar({
    required this.width,
    required this.height,
    this.borderRadius = const BorderRadius.all(Radius.circular(8)),
  });

  final double width;
  final double height;
  final BorderRadius borderRadius;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: width,
      height: height,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: AppColors.surfaceVariant,
          borderRadius: borderRadius,
        ),
      ),
    );
  }
}
