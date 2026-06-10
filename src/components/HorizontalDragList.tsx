/**
 * SortableRow — horizontal drag-to-reorder.
 * Built using React Native Gesture Handler and React Native Reanimated.
 * Gestures and animations run entirely on the UI thread.
 * Only triggers JS state updates when the drag-reorder is complete,
 * preventing any flickering/blinking or layouts recalculation during dragging.
 */

import React, { useState, useEffect, useCallback } from 'react'
import {
  View,
  ScrollView,
  StyleSheet,
} from 'react-native'
import { GestureDetector, Gesture } from 'react-native-gesture-handler'
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
  SharedValue,
} from 'react-native-reanimated'

const DEFAULT_ITEM_WIDTH = 120
const DEFAULT_GAP = 10

interface RenderInfo<T> {
  item: T
  isDragging: boolean
  drag: () => void
}

interface Props<T> {
  data: T[]
  keyExtractor: (item: T) => string
  renderItem: (info: RenderInfo<T>) => React.ReactNode
  onReorder: (newData: T[]) => void
  onDragBegin?: () => void
  itemWidth?: number
  gap?: number
  contentContainerStyle?: object
}

interface SortableItemProps<T> {
  item: T
  itemKey: string
  index: number
  dataLength: number
  cellWidth: number
  positions: SharedValue<string[]>
  data: T[]
  keyExtractor: (item: T) => string
  renderItem: (info: RenderInfo<T>) => React.ReactNode
  onReorder: (newData: T[]) => void
  onDragBegin?: () => void
  setScrollingEnabled: (enabled: boolean) => void
}

function SortableItem<T>({
  item,
  itemKey,
  index,
  dataLength,
  cellWidth,
  positions,
  data,
  keyExtractor,
  renderItem,
  onReorder,
  onDragBegin,
  setScrollingEnabled,
}: SortableItemProps<T>) {
  const isDragging = useSharedValue(false)
  const absoluteX = useSharedValue(0)
  const startSlot = useSharedValue(0)

  const finalizeReorder = useCallback((finalPositions: string[]) => {
    const sortedData = [...data].sort((a, b) => {
      const keyA = keyExtractor(a)
      const keyB = keyExtractor(b)
      return finalPositions.indexOf(keyA) - finalPositions.indexOf(keyB)
    })
    onReorder(sortedData)
  }, [data, keyExtractor, onReorder])

  const panGesture = Gesture.Pan()
    .activateAfterLongPress(250)
    .onStart(() => {
      isDragging.value = true
      const currentSlot = positions.value.indexOf(itemKey)
      const slot = currentSlot !== -1 ? currentSlot : index
      startSlot.value = slot
      absoluteX.value = slot * cellWidth
      runOnJS(setScrollingEnabled)(false)
      if (onDragBegin) {
        runOnJS(onDragBegin)()
      }
    })
    .onUpdate((event) => {
      absoluteX.value = startSlot.value * cellWidth + event.translationX

      const currentSlot = positions.value.indexOf(itemKey)
      const slot = currentSlot !== -1 ? currentSlot : index
      const newSlot = Math.round(absoluteX.value / cellWidth)
      const boundedSlot = Math.max(0, Math.min(dataLength - 1, newSlot))

      if (boundedSlot !== slot) {
        const newPositions = [...positions.value]
        const targetKey = positions.value[boundedSlot]
        if (targetKey) {
          newPositions[slot] = targetKey
          newPositions[boundedSlot] = itemKey
          positions.value = newPositions
        }
      }
    })
    .onEnd(() => {
      runOnJS(setScrollingEnabled)(true)

      const currentSlot = positions.value.indexOf(itemKey)
      const slot = currentSlot !== -1 ? currentSlot : index
      
      absoluteX.value = withTiming(slot * cellWidth, { duration: 200 }, () => {
        isDragging.value = false
        runOnJS(finalizeReorder)(positions.value)
      })
    })

  const animatedStyle = useAnimatedStyle(() => {
    const currentSlot = positions.value.indexOf(itemKey)
    const slot = currentSlot !== -1 ? currentSlot : index
    const destination = slot * cellWidth

    if (isDragging.value) {
      return {
        transform: [
          { translateX: absoluteX.value },
        ],
        zIndex: 999,
      }
    }

    return {
      transform: [
        { translateX: withTiming(destination, { duration: 200 }) },
      ],
      zIndex: 1,
    }
  })

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View style={[styles.cell, animatedStyle]}>
        {renderItem({
          item,
          isDragging: isDragging.value,
          drag: () => {}, // Pan is initiated by activateAfterLongPress automatically
        })}
      </Animated.View>
    </GestureDetector>
  )
}

export function SortableRow<T>({
  data,
  keyExtractor,
  renderItem,
  onReorder,
  onDragBegin,
  itemWidth = DEFAULT_ITEM_WIDTH,
  gap = DEFAULT_GAP,
  contentContainerStyle,
}: Props<T>) {
  const [scrollingEnabled, setScrollingEnabled] = useState(true)
  const cellWidth = itemWidth + gap

  const positions = useSharedValue<string[]>([])

  // Update positions mapping when data changes
  useEffect(() => {
    positions.value = data.map(keyExtractor)
  }, [data, keyExtractor])

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      scrollEnabled={scrollingEnabled}
      contentContainerStyle={[contentContainerStyle, styles.container]}
    >
      <View style={{ width: data.length * cellWidth, height: itemWidth + 24 }}>
        {data.map((item, index) => {
          const itemKey = keyExtractor(item)
          return (
            <SortableItem
              key={itemKey}
              item={item}
              itemKey={itemKey}
              index={index}
              dataLength={data.length}
              cellWidth={cellWidth}
              positions={positions}
              data={data}
              keyExtractor={keyExtractor}
              renderItem={renderItem}
              onReorder={onReorder}
              onDragBegin={onDragBegin}
              setScrollingEnabled={setScrollingEnabled}
            />
          )
        })}
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { alignItems: 'flex-start' },
  cell: {
    position: 'absolute',
    top: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
  },
})
