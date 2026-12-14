<template>
  <div>
    <!-- 遷移の間、画面の上に細いバーを出す（ページの await useFetch が遷移を止めている間） -->
    <NuxtLoadingIndicator color="#2563eb" />
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>
