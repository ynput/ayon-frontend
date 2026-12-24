import axios from 'axios'

// Secure only over https: self-hosted servers often run plain http on a local network, where
// browsers drop a Secure cookie (only localhost is exempt) and thumbnails would fail with 401
const cookieAttributes = () =>
  `path=/; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`

// How ayon-frontend keeps a session: the token in localStorage, on axios requests and in a
// cookie (for <img>, <video> and downloads). Shared so the addon dev shell does the same.
export const storeAccessToken = (accessToken: string) => {
  localStorage.setItem('accessToken', accessToken)
  axios.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`
  document.cookie = `accessToken=${accessToken}; max-age=86400; ${cookieAttributes()}`
}

export const clearAccessToken = () => {
  localStorage.removeItem('accessToken')
  delete axios.defaults.headers.common['Authorization']
  document.cookie = `accessToken=; max-age=0; ${cookieAttributes()}`
}
