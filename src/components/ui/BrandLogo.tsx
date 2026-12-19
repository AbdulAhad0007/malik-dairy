import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  variant?: 'stacked' | 'horizontal' | 'symbol';
  inverted?: boolean;
}

/**
 * Malik Dairy official brand identity using the supplied bottle logo assets.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showTagline = true,
  variant = 'stacked',
  inverted = false,
}) => {
  const { colors } = useTheme();

  if (variant === 'symbol') {
    const dim = size === 'lg' ? 68 : size === 'md' ? 42 : 30;
    return (
      <Image
        source={require('../../../assets/icon.png')}
        style={{ width: dim, height: dim, borderRadius: dim * 0.22 }}
        resizeMode="contain"
      />
    );
  }

  if (variant === 'horizontal') {
    const dim = size === 'lg' ? 44 : size === 'md' ? 36 : 30;
    const titleSize = size === 'lg' ? 18 : size === 'md' ? 15 : 14;
    return (
      <View style={styles.horizontal}>
        <Image
          source={require('../../../assets/icon.png')}
          style={{ width: dim, height: dim, borderRadius: 6 }}
          resizeMode="contain"
        />
        <View>
          <Text
            style={[
              styles.title,
              { color: inverted ? '#FFFFFF' : colors.text, fontSize: titleSize, letterSpacing: 2 },
            ]}
          >
            MALIK DAIRY
          </Text>
          {showTagline && (
            <Text
              style={[
                styles.tagline,
                { color: inverted ? '#C9D8D0' : colors.primary, fontSize: 8.5 },
              ]}
            >
              FRESHNESS YOU CAN TRUST
            </Text>
          )}
        </View>
      </View>
    );
  }

  const stackedDim = size === 'lg' ? 210 : size === 'md' ? 150 : 110;
  return (
    <View style={styles.stacked}>
      <Image
        source={require('../../../assets/branding/malik-dairy-original.jpg')}
        style={{ width: stackedDim, height: stackedDim }}
        resizeMode="contain"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  stacked: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  horizontal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  tagline: {
    fontWeight: '600',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginTop: 1,
  },
});
