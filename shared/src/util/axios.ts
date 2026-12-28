import axios, { type AxiosError } from 'axios'
import { getAxiosUnauthorizedHandler } from './axiosSession'

// axios as AYON uses it: import axios from here, not from 'axios'. The first import sets it up, so
// axios loads with the first code that makes a request instead of at start up:
// - every request without its own Authorization header gets the session token (accessToken.ts)
//   and this window's sender id (X-Sender)
// - a 401 answer calls the app's handler (setAxiosUnauthorizedHandler)
axios.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken')
  if (token && !config.headers.has('Authorization')) {
    config.headers.set('Authorization', `Bearer ${token}`)
  }
  const senderId = (window as { senderId?: string }).senderId
  if (senderId && !config.headers.has('X-Sender')) config.headers.set('X-Sender', senderId)
  return config
})

axios.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) getAxiosUnauthorizedHandler()?.()
    return Promise.reject(error)
  },
)

export default axios
