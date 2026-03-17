import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Animated,
  Platform,
  TouchableWithoutFeedback,
} from 'react-native';
import { Image } from 'expo-image';

const THUMB_SIZE = 76;

export interface ImageItem {
  id: string;
  uri: string;
  fileName: string;
  timestamp: string;
  width: number;
  height: number;
}

interface ImageCardProps {
  item: ImageItem;
  index: number;
  onTimestampChange: (id: string, value: string) => void;
  onPasteLast: (id: string) => void;
  onRemove: (id: string) => void;
  onPreview: (item: ImageItem) => void;
  canPaste: boolean;
}

export default function ImageCard({
  item,
  index,
  onTimestampChange,
  onPasteLast,
  onRemove,
  onPreview,
  canPaste,
}: ImageCardProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    const delay = Math.min(index * 60, 400);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 350,
        delay,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 350,
        delay,
        useNativeDriver: true,
      }),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const megapixels = ((item.width * item.height) / 1_000_000).toFixed(1);

  return (
    <Animated.View style={[styles.card, { opacity, transform: [{ translateY }] }]}>
      {/* Index badge */}
      <View style={styles.indexBadge}>
        <Text style={styles.indexText}>{index + 1}</Text>
      </View>

      {/* Thumbnail */}
      <TouchableWithoutFeedback onPress={() => onPreview(item)}>
        <View style={styles.thumbContainer}>
          <Image
            source={{ uri: item.uri }}
            style={styles.thumbnail}
            contentFit="cover"
            transition={200}
          />
          <View style={styles.thumbOverlay}>
            <Text style={styles.previewIcon}>⤢</Text>
          </View>
        </View>
      </TouchableWithoutFeedback>

      {/* Info & Input */}
      <View style={styles.info}>
        <View style={styles.fileRow}>
          <Text style={styles.fileName} numberOfLines={1} ellipsizeMode="middle">
            {item.fileName}
          </Text>
          <TouchableOpacity
            onPress={() => onRemove(item.id)}
            style={styles.removeBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.removeText}>✕</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.resolution}>
          {item.width}×{item.height} · {megapixels}MP
        </Text>

        <TextInput
          style={styles.timestampInput}
          value={item.timestamp}
          onChangeText={(v) => onTimestampChange(item.id, v)}
          placeholder="dd MMM yyyy hh:mm:ss a"
          placeholderTextColor="#555"
          selectionColor="#007AFF"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
        />

        <TouchableOpacity
          style={[styles.pasteBtn, !canPaste && styles.pasteBtnDisabled]}
          onPress={() => onPasteLast(item.id)}
          disabled={!canPaste}
        >
          <Text style={[styles.pasteBtnText, !canPaste && styles.pasteBtnTextDisabled]}>
            ⬆ Paste Last
          </Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: '#1E1E1E',
    borderRadius: 14,
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    alignItems: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  indexBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  indexText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '700',
  },
  thumbContainer: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: 10,
    overflow: 'hidden',
    marginRight: 12,
    backgroundColor: '#2A2A2A',
  },
  thumbnail: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
  },
  thumbOverlay: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 4,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewIcon: {
    color: '#FFF',
    fontSize: 12,
  },
  info: {
    flex: 1,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  fileName: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
    marginRight: 8,
  },
  removeBtn: {
    padding: 2,
  },
  removeText: {
    color: '#666',
    fontSize: 12,
  },
  resolution: {
    color: '#777',
    fontSize: 11,
    marginBottom: 8,
  },
  timestampInput: {
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: '#F0F0F0',
    fontSize: 13,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#333',
  },
  pasteBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#252525',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#007AFF44',
  },
  pasteBtnDisabled: {
    borderColor: '#333',
  },
  pasteBtnText: {
    color: '#007AFF',
    fontSize: 12,
    fontWeight: '600',
  },
  pasteBtnTextDisabled: {
    color: '#444',
  },
});

