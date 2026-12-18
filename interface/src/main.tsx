import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { TimeProvider } from './hooks/TimeProvider';

const darkTheme = createTheme({
  palette: {
    mode: 'dark',
    background: {
      default: "#212226"
    }
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider theme={darkTheme}>
      <CssBaseline />
      <TimeProvider>
        <App />
      </TimeProvider>
    </ThemeProvider>
  </React.StrictMode>,
)