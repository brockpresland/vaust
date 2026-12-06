<script setup>
defineProps({ route: { type: Object, required: true } });
</script>

<template>
  <article v-if="route.content">
    <h1>{{ route.content.title }}</h1>
    <p v-if="route.content.fields.subtitle">{{ route.content.fields.subtitle }}</p>
  </article>
  <template v-else>
    <h1>{{ { archive: 'Archive', search: 'Search results', missing: 'Page not found' }[route.kind] }}</h1>
    <ul v-if="route.items?.length">
      <li v-for="item in route.items" :key="item.id">
        <RouterLink :to="item.permalink">{{ item.title }}</RouterLink>
      </li>
    </ul>
  </template>
</template>
