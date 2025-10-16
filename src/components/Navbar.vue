<script setup>
import { ref, reactive } from "vue";
</script>

<template>
  <div class="navbar">
    <img src="../assets/img/ChoozMo_logo.png" alt="" class="main-logo me-auto"  />
    <!-- <img src="../assets/img/fet_logo.png" alt="" class="sub-logo"  /> -->
    <!-- <p class="mx-1"></p> -->
    <!-- <img src="../assets/img/SYSTEX_logo.png" alt="" class="systex-logo" /> -->
  </div>
</template>

<style lang="scss" scoped>
.main-logo {
  width: 130px;
  height: auto;
  object-fit: cover;
  @media (min-width:1440px) {
    width: 180px;
  }
}
.sub-logo{
  width: 110px;
  object-fit: cover;
  height: auto;

  @media (min-width:1440px) {
    width: 130px;
  }

}
.navbar {
  display: flex;
  align-items: center;
  position: fixed;
  top: 0;
  right: 0;
  left: 0;
  z-index: 50;
  padding: 10px 15px;
    background-color: #fafcf7;
    border: 2px solid var(--sub-color);
    border-bottom: none;
    border-radius: 10px 10px 0 0;
  p {
    font-size: 24px;
  }
  // .logo {
  //   max-width: 150px;

  //   @media (max-width: 575px) {
  //     max-width: 110px;
  //   }
  // }

  .systex-logo {
    max-width: 200px;
    object-fit: contain;
  }
}
</style>
