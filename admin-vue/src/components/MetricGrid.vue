<template>
  <div class="metric-grid">
    <article v-for="item in items" :key="item.label" class="metric-card">
      <span>{{ item.label }}</span>
      <strong>{{ item.value }}</strong>
      <em v-if="item.note">{{ item.note }}</em>
    </article>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  items: Array<{ label: string; value: string | number; note?: string }>
}>()
</script>
