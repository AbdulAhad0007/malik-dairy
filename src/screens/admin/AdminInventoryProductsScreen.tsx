import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { useTheme } from '../../theme/ThemeProvider';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import { MOCK_INVENTORY, MOCK_PRODUCTS } from '../../data/mockData';
import { InventoryRecord, Product } from '../../types/database';
import { Spacing } from '../../theme/tokens';

export const AdminInventoryProductsScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<InventoryRecord[]>([]);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setProducts(MOCK_PRODUCTS);
      setInventory(MOCK_INVENTORY);
      const pMap: Record<string, string> = {};
      MOCK_PRODUCTS.forEach((p) => {
        pMap[p.id] = String(p.current_price_per_unit);
      });
      setPriceDrafts(pMap);
      return;
    }
    setRefreshing(true);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const [{ data: prods }, { data: invs }] = await Promise.all([
        supabase.from('products').select('*').order('sort_order'),
        supabase.from('inventory').select('*, product:products(name, name_hi)').eq('stock_date', todayIso),
      ]);
      const prodList = (prods as Product[]) ?? [];
      setProducts(prodList);
      setInventory((invs as InventoryRecord[]) ?? []);

      const pMap: Record<string, string> = {};
      prodList.forEach((p) => {
        pMap[p.id] = String(p.current_price_per_unit);
      });
      setPriceDrafts(pMap);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUpdatePrice = async (productId: string) => {
    const val = Number(priceDrafts[productId]);
    if (Number.isNaN(val) || val <= 0) {
      Alert.alert(t('brand.name'), 'Enter a valid price');
      return;
    }
    const { error } = await supabase
      .from('products')
      .update({ current_price_per_unit: val })
      .eq('id', productId);

    if (error) Alert.alert(t('brand.name'), error.message);
    else {
      Alert.alert(t('brand.name'), 'Milk rate updated. Historical orders remain unchanged.');
      loadData();
    }
  };

  const handleAdjustStock = async (productId: string, type: 'received' | 'wastage') => {
    const litres = Number(stockDrafts[productId] ?? '0');
    if (Number.isNaN(litres) || litres <= 0) {
      Alert.alert(t('brand.name'), 'Enter quantity in Litres');
      return;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const { error } = await supabase.rpc('adjust_inventory_tx', {
      p_product_id: productId,
      p_stock_date: todayIso,
      p_transaction_type: type,
      p_quantity_ml: Math.round(litres * 1000),
      p_notes: `${type} recorded via Admin app`,
    });
    if (error) Alert.alert(t('brand.name'), error.message);
    else {
      setStockDrafts((prev) => ({ ...prev, [productId]: '' }));
      loadData();
    }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={loadData}>
      <Text style={[styles.heading, { color: colors.text }]}>{t('admin.productsPricing')}</Text>

      {products.map((p) => {
        const inv = inventory.find((i) => i.product_id === p.id);
        return (
          <Card key={p.id}>
            <Text style={[styles.title, { color: colors.text }]}>{p.name}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: Spacing.sm }}>
              Remaining Today: {inv ? (inv.remaining_ml / 1000).toFixed(2) : '0.00'} L • Sold:{' '}
              {inv ? (inv.sold_ml / 1000).toFixed(2) : '0.00'} L
            </Text>

            <Input
              label={`${t('admin.updatePrice')} (₹ / ${p.unit_label})`}
              keyboardType="numeric"
              value={priceDrafts[p.id] ?? ''}
              onChangeText={(txt) => setPriceDrafts((prev) => ({ ...prev, [p.id]: txt }))}
            />
            <Button title={t('common.save')} onPress={() => handleUpdatePrice(p.id)} />

            <View style={{ marginTop: Spacing.md }}>
              <Input
                label="Stock Adjustment (Litres)"
                placeholder="e.g. 50"
                keyboardType="numeric"
                value={stockDrafts[p.id] ?? ''}
                onChangeText={(txt) => setStockDrafts((prev) => ({ ...prev, [p.id]: txt }))}
              />
              <View style={styles.rowGap}>
                <Button
                  title={t('admin.addStock')}
                  onPress={() => handleAdjustStock(p.id, 'received')}
                  style={{ flex: 1 }}
                />
                <Button
                  title={t('admin.recordWastage')}
                  variant="danger"
                  onPress={() => handleAdjustStock(p.id, 'wastage')}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </Card>
        );
      })}
    </Screen>
  );
};

const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '700', marginBottom: Spacing.md },
  title: { fontSize: 17, fontWeight: '700', marginBottom: 4 },
  rowGap: { flexDirection: 'row', gap: 10 },
});
