import React, { useState, useEffect, useRef } from 'react';
import { ShoppingCart, Search, Barcode, Trash2, Plus, Minus, DollarSign, CreditCard, Smartphone, Printer, X, User, TrendingUp, Package, RefreshCw } from 'lucide-react';

const POSSystem = () => {
  // Estado inicial
  const [config, setConfig] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('todas');
  const [selectedPayment, setSelectedPayment] = useState('efectivo');
  const [showCheckout, setShowCheckout] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [lastSale, setLastSale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const barcodeRef = useRef(null);

  // Configuración de la API
  const API_URL = window.WORDPRESS_CONFIG?.apiUrl || '/wp-json/pos/v1';
  const NONCE = window.WORDPRESS_CONFIG?.nonce || '';

  // Headers para las peticiones
  const getHeaders = () => ({
    'Content-Type': 'application/json',
    'X-WP-Nonce': NONCE
  });

  // Cargar datos iniciales
  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      // Cargar configuración, usuario y productos en paralelo
      const [configRes, userRes, productsRes] = await Promise.all([
        fetch(`${API_URL}/config`, { headers: getHeaders() }),
        fetch(`${API_URL}/user`, { headers: getHeaders() }),
        fetch(`${API_URL}/products`, { headers: getHeaders() })
      ]);

      const configData = await configRes.json();
      const userData = await userRes.json();
      const productsData = await productsRes.json();

      setConfig(configData);
      setCurrentUser(userData);
      setProducts(productsData);
      setLoading(false);
    } catch (err) {
      console.error('Error cargando datos:', err);
      setError('Error al cargar datos de WordPress');
      setLoading(false);
    }
  };

  // Recargar productos
  const reloadProducts = async () => {
    try {
      const response = await fetch(`${API_URL}/products`, { headers: getHeaders() });
      const data = await response.json();
      setProducts(data);
    } catch (err) {
      console.error('Error recargando productos:', err);
    }
  };

  const categories = ['todas', ...new Set(products.map(p => p.category))];

  // Manejo de código de barras
  useEffect(() => {
    const handleKeyPress = (e) => {
      if (e.key === 'Enter' && barcodeInput) {
        searchByBarcode(barcodeInput);
        setBarcodeInput('');
      }
    };
    window.addEventListener('keypress', handleKeyPress);
    return () => window.removeEventListener('keypress', handleKeyPress);
  }, [barcodeInput, products]);

  const searchByBarcode = (barcode) => {
    const product = products.find(p => p.barcode === barcode);
    if (product && product.stock > 0) {
      addToCart(product);
    } else {
      alert(product ? 'Producto sin stock' : 'Producto no encontrado');
    }
  };

  const addToCart = (product) => {
    const existingItem = cart.find(item => item.id === product.id);
    if (existingItem) {
      if (existingItem.quantity < product.stock) {
        setCart(cart.map(item =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        ));
      } else {
        alert('Stock insuficiente');
      }
    } else {
      setCart([...cart, { ...product, quantity: 1 }]);
    }
  };

  const updateQuantity = (productId, change) => {
    const product = products.find(p => p.id === productId);
    setCart(cart.map(item => {
      if (item.id === productId) {
        const newQuantity = item.quantity + change;
        if (newQuantity <= 0) return null;
        if (newQuantity > product.stock) {
          alert('Stock insuficiente');
          return item;
        }
        return { ...item, quantity: newQuantity };
      }
      return item;
    }).filter(Boolean));
  };

  const removeFromCart = (productId) => {
    setCart(cart.filter(item => item.id !== productId));
  };

  const getTotal = () => {
    return cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  };

  const processSale = async () => {
    setLoading(true);
    
    const saleData = {
      items: cart.map(item => ({
        id: item.id,
        quantity: item.quantity,
        name: item.name,
        price: item.price,
        barcode: item.barcode
      })),
      total: getTotal(),
      paymentMethod: selectedPayment,
      date: new Date().toLocaleString('es-CL'),
      seller: currentUser.name,
      sellerId: currentUser.id
    };

    try {
      const response = await fetch(`${API_URL}/sale`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(saleData)
      });

      const result = await response.json();

      if (result.success) {
        setLastSale(saleData);
        setShowReceipt(true);
        setShowCheckout(false);
        
        // Actualizar ventas del vendedor
        setCurrentUser({
          ...currentUser,
          sales_today: currentUser.sales_today + getTotal()
        });
        
        // Recargar productos para actualizar stock
        await reloadProducts();
        
        setCart([]);
      } else {
        alert('Error al procesar la venta: ' + (result.message || 'Error desconocido'));
      }
    } catch (err) {
      console.error('Error procesando venta:', err);
      alert('Error al procesar la venta');
    } finally {
      setLoading(false);
    }
  };

  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         p.barcode.includes(searchTerm);
    const matchesCategory = selectedCategory === 'todas' || p.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const formatPrice = (price) => {
    return new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: 'CLP'
    }).format(price);
  };

  // Pantalla de carga
  if (loading && !config) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="animate-spin mx-auto mb-4" size={48} />
          <p className="text-gray-600 text-lg">Cargando sistema POS...</p>
        </div>
      </div>
    );
  }

  // Pantalla de error
  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 text-lg mb-4">{error}</p>
          <button 
            onClick={loadInitialData}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const theme = config || {
    colors: { primary: '#6366f1', primaryDark: '#4f46e5', primaryLight: '#eef2ff' },
    business: { name: 'Cargando...', logo: '', rut: '', address: '' }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-md p-4 mb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3">
                {theme.business.logo ? (
                  <img 
                    src={theme.business.logo} 
                    alt="Logo"
                    className="h-14 w-auto object-contain"
                  />
                ) : (
                  <div 
                    className="w-14 h-14 rounded-lg flex items-center justify-center text-white font-bold text-xl"
                    style={{ backgroundColor: theme.colors.primary }}
                  >
                    {theme.business.name.substring(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <h1 className="text-2xl font-bold text-gray-800">{theme.business.name}</h1>
                  <p className="text-sm text-gray-500">Sistema POS - Ventas Presenciales</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-6">
              <div className="text-right">
                <p className="text-sm text-gray-500">
                  {new Date().toLocaleDateString('es-CL', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
                <div className="flex items-center gap-2 justify-end mt-1">
                  <TrendingUp size={16} style={{ color: theme.colors.secondary || '#10b981' }} />
                  <span className="font-bold" style={{ color: theme.colors.secondary || '#10b981' }}>
                    Ventas hoy: {currentUser ? formatPrice(currentUser.sales_today) : '$0'}
                  </span>
                </div>
              </div>
              {currentUser && (
                <div 
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-white"
                  style={{ backgroundColor: theme.colors.primary }}
                >
                  <User size={20} />
                  <div className="text-sm">
                    <p className="font-semibold">{currentUser.name}</p>
                    <p className="text-xs opacity-90">{currentUser.role}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Panel de Productos */}
          <div className="lg:col-span-2 space-y-4">
            {/* Búsqueda y Filtros */}
            <div className="bg-white rounded-lg shadow-md p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                <div className="relative">
                  <Search className="absolute left-3 top-3 text-gray-400" size={20} />
                  <input
                    type="text"
                    placeholder="Buscar producto por nombre o código..."
                    className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:border-transparent"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <div className="relative">
                  <Barcode className="absolute left-3 top-3 text-gray-400" size={20} />
                  <input
                    ref={barcodeRef}
                    type="text"
                    placeholder="Escanear código de barras (Enter)..."
                    className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                  />
                </div>
              </div>
              
              <div className="flex gap-2 overflow-x-auto pb-2">
                {categories.map(cat => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-4 py-2 rounded-lg font-medium whitespace-nowrap transition-all ${
                      selectedCategory === cat
                        ? 'text-white shadow-md'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                    style={selectedCategory === cat ? { backgroundColor: theme.colors.primary } : {}}
                  >
                    {cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {/* Tabla de Productos */}
            <div className="bg-white rounded-lg shadow-md overflow-hidden">
              <div className="p-4 bg-gray-50 border-b">
                <div className="flex items-center gap-2">
                  <Package size={20} style={{ color: theme.colors.primary }} />
                  <h2 className="text-lg font-bold text-gray-800">Productos Disponibles</h2>
                  <span className="ml-auto text-sm text-gray-600">{filteredProducts.length} productos</span>
                  <button
                    onClick={reloadProducts}
                    className="ml-2 p-2 hover:bg-gray-200 rounded-lg transition-colors"
                    title="Recargar productos"
                  >
                    <RefreshCw size={16} />
                  </button>
                </div>
              </div>
              
              <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Producto</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Categoría</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Condición</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Precio</th>
                      <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase">Stock</th>
                      <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {filteredProducts.map(product => (
                      <tr 
                        key={product.id} 
                        className={`hover:bg-gray-50 transition-colors ${product.stock === 0 ? 'opacity-50' : ''}`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <img 
                              src={product.image} 
                              alt={product.name}
                              className="w-12 h-12 rounded-lg object-cover border border-gray-200"
                            />
                            <div>
                              <p className="font-semibold text-gray-800 text-sm">{product.name}</p>
                              <p className="text-xs text-gray-500 font-mono">{product.barcode}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span 
                            className="inline-block px-2 py-1 text-xs font-medium rounded"
                            style={{ 
                              backgroundColor: `${theme.colors.primary}20`,
                              color: theme.colors.primaryDark
                            }}
                          >
                            {product.category}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2 py-1 text-xs font-medium rounded ${
                            product.condition === 'nuevo' 
                              ? 'bg-green-100 text-green-700' 
                              : 'bg-yellow-100 text-yellow-700'
                          }`}>
                            {product.condition === 'nuevo' ? 'Nuevo' : 'Usado'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="font-bold" style={{ color: theme.colors.primary }}>
                            {formatPrice(product.price)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`font-semibold ${
                            product.stock > 5 ? 'text-green-600' : 
                            product.stock > 0 ? 'text-orange-600' : 
                            'text-red-600'
                          }`}>
                            {product.stock}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => addToCart(product)}
                            disabled={product.stock === 0}
                            className={`px-4 py-2 rounded-lg font-medium transition-all text-white ${
                              product.stock === 0
                                ? 'bg-gray-300 cursor-not-allowed'
                                : 'shadow-sm hover:shadow-md'
                            }`}
                            style={product.stock > 0 ? { backgroundColor: theme.colors.primary } : {}}
                          >
                            {product.stock === 0 ? 'Sin Stock' : 'Agregar'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                
                {filteredProducts.length === 0 && (
                  <div className="text-center py-12 text-gray-400">
                    <Package size={48} className="mx-auto mb-3 opacity-50" />
                    <p>No se encontraron productos</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Carrito de Compras */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-md p-4 sticky top-4">
              <div className="flex items-center gap-2 mb-4 pb-3 border-b">
                <ShoppingCart style={{ color: theme.colors.primary }} size={24} />
                <h2 className="text-xl font-bold text-gray-800">Carrito</h2>
                <span 
                  className="ml-auto px-3 py-1 rounded-full text-sm font-bold"
                  style={{ 
                    backgroundColor: theme.colors.primaryLight,
                    color: theme.colors.primaryDark
                  }}
                >
                  {cart.reduce((sum, item) => sum + item.quantity, 0)}
                </span>
              </div>

              <div className="space-y-2 max-h-[450px] overflow-y-auto mb-4">
                {cart.length === 0 ? (
                  <div className="text-center py-12 text-gray-400">
                    <ShoppingCart size={48} className="mx-auto mb-3 opacity-50" />
                    <p className="text-sm">Carrito vacío</p>
                    <p className="text-xs mt-1">Agrega productos para comenzar</p>
                  </div>
                ) : (
                  cart.map(item => (
                    <div key={item.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                      <div className="flex items-start gap-3 mb-2">
                        <img 
                          src={item.image} 
                          alt={item.name}
                          className="w-14 h-14 rounded object-cover"
                        />
                        <div className="flex-1 min-w-0">
                          <h4 className="font-semibold text-gray-800 text-sm truncate">{item.name}</h4>
                          <p className="font-bold text-sm" style={{ color: theme.colors.primary }}>
                            {formatPrice(item.price)}
                          </p>
                        </div>
                        <button
                          onClick={() => removeFromCart(item.id)}
                          className="text-red-500 hover:text-red-700 transition-colors"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 bg-white rounded-lg border border-gray-300">
                          <button
                            onClick={() => updateQuantity(item.id, -1)}
                            className="px-2 py-1 hover:bg-gray-100 rounded-l-lg transition-colors"
                          >
                            <Minus size={16} />
                          </button>
                          <span className="font-bold text-base w-10 text-center">{item.quantity}</span>
                          <button
                            onClick={() => updateQuantity(item.id, 1)}
                            className="px-2 py-1 hover:bg-gray-100 rounded-r-lg transition-colors"
                          >
                            <Plus size={16} />
                          </button>
                        </div>
                        <span className="font-bold text-gray-800">
                          {formatPrice(item.price * item.quantity)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {cart.length > 0 && (
                <>
                  <div className="border-t pt-4 mb-4 space-y-2">
                    <div className="flex justify-between text-sm text-gray-600">
                      <span>Subtotal:</span>
                      <span className="font-semibold">{formatPrice(getTotal())}</span>
                    </div>
                    <div className="flex justify-between text-xl font-bold">
                      <span className="text-gray-800">Total:</span>
                      <span style={{ color: theme.colors.primary }}>{formatPrice(getTotal())}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => setShowCheckout(true)}
                    disabled={loading}
                    className="w-full text-white py-3.5 rounded-lg font-bold text-base transition-all shadow-lg hover:shadow-xl disabled:opacity-50"
                    style={{ backgroundColor: theme.colors.primary }}
                  >
                    {loading ? 'Procesando...' : 'Procesar Venta'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modal de Checkout */}
      {showCheckout && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-2xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-gray-800">Método de Pago</h2>
              <button onClick={() => setShowCheckout(false)} className="text-gray-500 hover:text-gray-700">
                <X size={24} />
              </button>
            </div>

            <div className="space-y-3 mb-6">
              <button
                onClick={() => setSelectedPayment('efectivo')}
                className={`w-full flex items-center gap-3 p-4 rounded-lg border-2 transition-all ${
                  selectedPayment === 'efectivo' ? 'shadow-md' : 'border-gray-200 hover:border-gray-300'
                }`}
                style={selectedPayment === 'efectivo' ? {
                  borderColor: theme.colors.primary,
                  backgroundColor: theme.colors.primaryLight
                } : {}}
              >
                <DollarSign className="text-green-600" size={24} />
                <span className="font-semibold text-lg">Efectivo</span>
              </button>

              <button
                onClick={() => setSelectedPayment('transferencia')}
                className={`w-full flex items-center gap-3 p-4 rounded-lg border-2 transition-all ${
                  selectedPayment === 'transferencia' ? 'shadow-md' : 'border-gray-200 hover:border-gray-300'
                }`}
                style={selectedPayment === 'transferencia' ? {
                  borderColor: theme.colors.primary,
                  backgroundColor: theme.colors.primaryLight
                } : {}}
              >
                <Smartphone className="text-blue-600" size={24} />
                <span className="font-semibold text-lg">Transferencia</span>
              </button>

              <button
                onClick={() => setSelectedPayment('tarjeta')}
                className={`w-full flex items-center gap-3 p-4 rounded-lg border-2 transition-all ${
                  selectedPayment === 'tarjeta' ? 'shadow-md' : 'border-gray-200 hover:border-gray-300'
                }`}
                style={selectedPayment === 'tarjeta' ? {
                  borderColor: theme.colors.primary,
                  backgroundColor: theme.colors.primaryLight
                } : {}}
              >
                <CreditCard className="text-purple-600" size={24} />
                <span className="font-semibold text-lg">Tarjeta</span>
              </button>
            </div>

            <div className="bg-gray-50 rounded-lg p-4 mb-6">
              <div className="flex justify-between items-center mb-2">
                <span className="text-gray-600">Vendedor:</span>
                <span className="font-semibold">{currentUser?.name}</span>
              </div>
              <div className="flex justify-between items-center text-2xl font-bold pt-2 border-t">
                <span className="text-gray-700">Total:</span>
                <span style={{ color: theme.colors.primary }}>{formatPrice(getTotal())}</span>
              </div>
            </div>

            <button
              onClick={processSale}
              disabled={loading}
              className="w-full text-white py-4 rounded-lg font-bold text-lg transition-all shadow-lg disabled:opacity-50"
              style={{ backgroundColor: '#10b981' }}
            >
              {loading ? 'Procesando...' : 'Confirmar Venta'}
            </button>
          </div>
        </div>
      )}

      {/* Modal de Comprobante */}
      {showReceipt && lastSale && (
        <>
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-lg shadow-2xl max-w-md w-full p-6">
              <div className="text-center mb-6">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <span className="text-4xl">✓</span>
                </div>
                <h2 className="text-2xl font-bold text-green-600 mb-1">¡Venta Exitosa!</h2>
                <p className="text-gray-600">Venta registrada correctamente</p>
              </div>

              <div className="bg-gray-50 border-2 border-dashed border-gray-300 rounded-lg p-4 mb-6 max-h-64 overflow-y-auto">
                <div className="text-center text-xs space-y-1">
                  <p className="font-bold">{theme.business.name}</p>
                  <p>RUT: {theme.business.rut}</p>
                  <p className="text-gray-600">{lastSale.date}</p>
                  <div className="border-t border-gray-300 my-2"></div>
                  {lastSale.items.map((item, index) => (
                    <div key={index} className="text-left">
                      <p className="font-medium">{item.name}</p>
                      <p className="text-gray-500 font-mono text-xs">SKU: {item.barcode}</p>
                      <p className="text-gray-600">{item.quantity} x {formatPrice(item.price)} = {formatPrice(item.price * item.quantity)}</p>
                    </div>
                  ))}
                  <div className="border-t border-gray-300 my-2"></div>
                  <p className="font-bold text-base">TOTAL: {formatPrice(lastSale.total)}</p>
                  <p className="text-gray-600">Pago: {lastSale.paymentMethod}</p>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  onClick={() => window.print()}
                  className="w-full flex items-center justify-center gap-2 text-white py-3 rounded-lg font-semibold transition-all"
                  style={{ backgroundColor: theme.colors.primary }}
                >
                  <Printer size={20} />
                  Imprimir Comprobante
                </button>
                <button
                  onClick={() => setShowReceipt(false)}
                  className="w-full bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 transition-all"
                >
                  Nueva Venta
                </button>
              </div>
            </div>
          </div>

          {/* Comprobante para impresión */}
          <div className="print-only" style={{ display: 'none' }}>
            <style>{`
              @media print {
                body * { visibility: hidden; }
                .print-only, .print-only * { visibility: visible; }
                .print-only {
                  position: fixed;
                  left: 0;
                  top: 0;
                  width: 80mm;
                  display: block !important;
                }
                @page { size: 80mm auto; margin: 0; }
              }
            `}</style>
            
            <div style={{ 
              width: '80mm', 
              padding: '10mm 5mm',
              fontFamily: 'monospace',
              fontSize: '12px',
              lineHeight: '1.4',
              backgroundColor: 'white'
            }}>
              <div style={{ textAlign: 'center', marginBottom: '8px' }}>
                {theme.business.logo ? (
                  <img 
                    src={theme.business.logo} 
                    alt="Logo"
                    style={{ 
                      width: '60mm',
                      height: 'auto',
                      margin: '0 auto 8px',
                      display: 'block'
                    }}
                  />
                ) : (
                  <div style={{ 
                    width: '60mm',
                    height: '20mm',
                    margin: '0 auto 8px',
                    backgroundColor: theme.colors.primary,
                    borderRadius: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'white',
                    fontSize: '18px',
                    fontWeight: 'bold'
                  }}>
                    {theme.business.name}
                  </div>
                )}
                <div style={{ fontSize: '11px', marginBottom: '2px' }}>
                  <strong>{theme.business.name}</strong>
                </div>
                <div style={{ fontSize: '10px', color: '#666' }}>
                  RUT: {theme.business.rut}
                </div>
                <div style={{ fontSize: '10px', color: '#666' }}>
                  {theme.business.address}
                </div>
              </div>

              <div style={{ borderTop: '1px dashed #000', margin: '8px 0' }}></div>

              <div style={{ fontSize: '10px', marginBottom: '8px' }}>
                <div>Fecha: {lastSale.date}</div>
                <div>Vendedor: {lastSale.seller}</div>
                <div>Venta #{lastSale.sellerId}-{Date.now().toString().slice(-6)}</div>
              </div>

              <div style={{ borderTop: '1px dashed #000', margin: '8px 0' }}></div>

              <div style={{ marginBottom: '8px' }}>
                {lastSale.items.map((item, index) => (
                  <div key={index} style={{ marginBottom: '8px', borderBottom: '1px dotted #ddd', paddingBottom: '6px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 'bold', marginBottom: '2px' }}>
                      {item.name}
                    </div>
                    <div style={{ fontSize: '9px', color: '#666', marginBottom: '3px', fontFamily: 'monospace' }}>
                      SKU: {item.barcode}
                    </div>
                    <div style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between',
                      fontSize: '10px'
                    }}>
                      <span>{item.quantity} x {formatPrice(item.price)}</span>
                      <span style={{ fontWeight: 'bold' }}>
                        {formatPrice(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px dashed #000', margin: '8px 0' }}></div>

              <div style={{ 
                fontSize: '14px', 
                fontWeight: 'bold',
                display: 'flex',
                justifyContent: 'space-between',
                marginBottom: '8px'
              }}>
                <span>TOTAL:</span>
                <span>{formatPrice(lastSale.total)}</span>
              </div>

              <div style={{ 
                fontSize: '10px',
                textAlign: 'center',
                marginBottom: '8px'
              }}>
                Método de pago: <strong style={{ textTransform: 'uppercase' }}>{lastSale.paymentMethod}</strong>
              </div>

              <div style={{ borderTop: '1px dashed #000', margin: '8px 0' }}></div>

              <div style={{ 
                textAlign: 'center',
                fontSize: '10px',
                marginTop: '8px'
              }}>
                <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>
                  ¡Gracias por su compra!
                </div>
                <div style={{ color: '#666' }}>
                  {theme.business.name}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default POSSystem;