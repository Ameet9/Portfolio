import { defineComponent, h } from 'vue'
const page = (name: string, text: (p: Record<string, unknown>) => string) =>
  defineComponent({ name, props: { id: String, route: Object }, setup: (p) => () => h('section', { class: name }, text(p)) })
export const Home = page('Home', () => 'Home')
export const About = page('About', () => 'About')
export const UserProfile = page('UserProfile', (p) => `User ${p.id}`)
export const Admin = page('Admin', () => 'Admin area')
export const Login = page('Login', () => 'Please log in')
