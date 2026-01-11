// Esta función obtiene la configuración de WordPress cuando esté integrado
export const getWordPressConfig = async () => {
  try {
    // Cuando lo integres a WordPress, esto obtendrá los datos del tema
    const response = await fetch('/wp-json/pos/v1/config');
    const config = await response.json();
    return config;
  } catch (error) {
    // Valores por defecto mientras no esté en WordPress
    return {
      colors: {
        primary: '#6366f1',
        primaryDark: '#4f46e5', 
        primaryLight: '#eef2ff',
        secondary: '#10b981',
        accent: '#8b5cf6',
      },
      business: {
        name: 'Electrodigital',
        logo: '/assets/logo.png',
        rut: '12.345.678-9',
      }
    };
  }
};