import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  StatusBar,
  ScrollView,
} from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export default function PreviewScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    uri: string;
    timestamp: string;
    fileName: string;
    width: string;
    height: string;
  }>();

  const { uri, timestamp, fileName, width: wStr, height: hStr } = params;
  const imgWidth = parseInt(wStr ?? '0', 10);
  const imgHeight = parseInt(hStr ?? '0', 10);
  const megapixels = imgWidth && imgHeight
    ? ((imgWidth * imgHeight) / 1_000_000).toFixed(1)
    : null;

  const [imageLoaded, setImageLoaded] = useState(false);

  // Calculate display dimensions maintaining aspect ratio
  const maxW = SCREEN_WIDTH;
  const maxH = SCREEN_HEIGHT * 0.72;
  let displayWidth = maxW;
  let displayHeight = maxW;

  if (imgWidth && imgHeight) {
    const ratio = imgWidth / imgHeight;
    if (ratio > 1) {
      displayWidth = maxW;
      displayHeight = Math.min(maxW / ratio, maxH);
    } else {
      displayHeight = Math.min(maxH, maxW / ratio);
      displayWidth = displayHeight * ratio;
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.backArrow}>‹</Text>
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Preview
        </Text>
        <View style={styles.headerRight} />
      </View>

      {/* Image with timestamp overlay */}
      <ScrollView
        contentContainerStyle={styles.imageContainer}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={[styles.imageWrapper, { width: displayWidth, height: displayHeight }]}>
          <Image
            source={{ uri }}
            style={[styles.image, { width: displayWidth, height: displayHeight }]}
            contentFit="contain"
            transition={300}
            onLoad={() => setImageLoaded(true)}
          />

          {/* Timestamp overlay preview */}
          {imageLoaded && !!timestamp && (
            <View style={styles.tsOverlay}>
              <Text style={styles.tsText}>{timestamp}</Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Image info footer */}
      <View style={[styles.infoBar, { paddingBottom: insets.bottom + 12 }]}>
        {!!fileName && (
          <Text style={styles.infoFileName} numberOfLines={1} ellipsizeMode="middle">
            {fileName}
          </Text>
        )}
        <View style={styles.infoRow}>
          {!!imgWidth && !!imgHeight && (
            <View style={styles.infoPill}>
              <Text style={styles.infoPillText}>
                {imgWidth}×{imgHeight}
              </Text>
            </View>
          )}
          {!!megapixels && (
            <View style={styles.infoPill}>
              <Text style={styles.infoPillText}>{megapixels} MP</Text>
            </View>
          )}
          {!!timestamp && (
            <View style={[styles.infoPill, styles.infoPillBlue]}>
              <Text style={[styles.infoPillText, styles.infoPillTextBlue]}>
                🕐 {timestamp}
              </Text>
            </View>
          )}
        </View>
        <Text style={styles.infoNote}>
          ↘ Timestamp will appear in bottom-right corner of saved image
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#121212',
    borderBottomWidth: 1,
    borderBottomColor: '#1F1F1F',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minWidth: 70,
  },
  backArrow: {
    color: '#007AFF',
    fontSize: 28,
    lineHeight: 30,
    fontWeight: '300',
  },
  backText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '500',
  },
  headerTitle: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  headerRight: {
    minWidth: 70,
  },
  imageContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    minHeight: SCREEN_HEIGHT * 0.5,
  },
  imageWrapper: {
    position: 'relative',
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: '#111',
  },
  image: {
    borderRadius: 2,
  },
  tsOverlay: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  tsText: {
    color: '#FFF',
    fontSize: 11,
    fontFamily: 'monospace',
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  infoBar: {
    backgroundColor: '#121212',
    paddingTop: 16,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderTopColor: '#1F1F1F',
    gap: 10,
  },
  infoFileName: {
    color: '#DDD',
    fontSize: 14,
    fontWeight: '600',
  },
  infoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  infoPill: {
    backgroundColor: '#1E1E1E',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  infoPillBlue: {
    borderColor: '#007AFF44',
    backgroundColor: '#001633',
  },
  infoPillText: {
    color: '#888',
    fontSize: 12,
    fontWeight: '500',
  },
  infoPillTextBlue: {
    color: '#4A9FFF',
  },
  infoNote: {
    color: '#444',
    fontSize: 12,
    fontStyle: 'italic',
  },
});
