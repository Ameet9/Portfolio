import { ref } from 'vue'
/** Fake auth flag. NOTE: a client-side guard is UX only; the server must authorise every protected request. */
export const isLoggedIn = ref(false)
