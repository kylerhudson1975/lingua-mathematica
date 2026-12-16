// Built-in stress-test formulas (LaTeX). Generated from the stress suite.
window.STRESS_EXAMPLES = [
 {
  "id": "storm-geodesics",
  "name": "★ Scale-Dependent Geometry geodesics",
  "tex": "\\begin{matrix}\\frac{d^{2}x^{\\mu }}{d{\\lambda }^{2}}+{\\Gamma }_{\\alpha \\beta }^{\\mu }\\frac{dx^{\\alpha }}{d\\lambda }\\frac{dx^{\\beta }}{d\\lambda }+2{\\Gamma }_{\\alpha \\xi }^{\\mu }\\frac{dx^{\\alpha }}{d\\lambda }\\frac{d\\xi }{d\\lambda }+{\\Gamma }_{\\xi \\xi }^{\\mu }{\\left(\\frac{d\\xi }{d\\lambda }\\right)}^{2} & \\ =0 \\\\ \\  & \\ \\  \\\\ \\  & \\  \\\\ \\frac{d^{2}\\xi }{d{\\lambda }^{2}}+{\\Gamma }_{\\alpha \\beta }^{\\xi }\\frac{dx^{\\alpha }}{d\\lambda }\\frac{dx^{\\beta }}{d\\lambda }+2{\\Gamma }_{\\alpha \\xi }^{\\xi }\\frac{dx^{\\alpha }}{d\\lambda }\\frac{d\\xi }{d\\lambda }+{\\Gamma }_{\\xi \\xi }^{\\xi }{\\left(\\frac{d\\xi }{d\\lambda }\\right)}^{2} & \\ =0\\end{matrix}"
 },
 {
  "id": "maxwell-diff",
  "name": "Maxwell (differential form)",
  "tex": "\\begin{aligned} \\nabla \\cdot \\mathbf{E} &= \\frac{\\rho}{\\varepsilon_0} \\\\ \\nabla \\cdot \\mathbf{B} &= 0 \\\\ \\nabla \\times \\mathbf{E} &= -\\frac{\\partial \\mathbf{B}}{\\partial t} \\\\ \\nabla \\times \\mathbf{B} &= \\mu_0 \\mathbf{J} + \\mu_0 \\varepsilon_0 \\frac{\\partial \\mathbf{E}}{\\partial t} \\end{aligned}"
 },
 {
  "id": "maxwell-int",
  "name": "Maxwell (integral form)",
  "tex": "\\begin{aligned} \\oint_{\\partial \\Omega} \\mathbf{E} \\cdot d\\mathbf{A} &= \\frac{Q_{\\text{enc}}}{\\varepsilon_0} \\\\ \\oint_{\\partial \\Omega} \\mathbf{B} \\cdot d\\mathbf{A} &= 0 \\\\ \\oint_{\\partial \\Sigma} \\mathbf{E} \\cdot d\\boldsymbol{\\ell} &= -\\frac{d}{dt} \\int_{\\Sigma} \\mathbf{B} \\cdot d\\mathbf{A} \\\\ \\oint_{\\partial \\Sigma} \\mathbf{B} \\cdot d\\boldsymbol{\\ell} &= \\mu_0 I_{\\text{enc}} + \\mu_0 \\varepsilon_0 \\frac{d}{dt} \\int_{\\Sigma} \\mathbf{E} \\cdot d\\mathbf{A} \\end{aligned}"
 },
 {
  "id": "einstein",
  "name": "Einstein field equations",
  "tex": "G_{\\mu\\nu} + \\Lambda g_{\\mu\\nu} = \\frac{8\\pi G}{c^4} T_{\\mu\\nu}"
 },
 {
  "id": "christoffel",
  "name": "Christoffel symbols",
  "tex": "\\Gamma^{\\lambda}{}_{\\mu\\nu} = \\frac{1}{2} g^{\\lambda\\rho} \\left( \\partial_{\\mu} g_{\\nu\\rho} + \\partial_{\\nu} g_{\\rho\\mu} - \\partial_{\\rho} g_{\\mu\\nu} \\right)"
 },
 {
  "id": "riemann",
  "name": "Riemann tensor (mixed indices)",
  "tex": "R^{\\rho}{}_{\\sigma\\mu\\nu} = \\partial_{\\mu} \\Gamma^{\\rho}{}_{\\nu\\sigma} - \\partial_{\\nu} \\Gamma^{\\rho}{}_{\\mu\\sigma} + \\Gamma^{\\rho}{}_{\\mu\\lambda} \\Gamma^{\\lambda}{}_{\\nu\\sigma} - \\Gamma^{\\rho}{}_{\\nu\\lambda} \\Gamma^{\\lambda}{}_{\\mu\\sigma}"
 },
 {
  "id": "schrodinger",
  "name": "Time-dependent Schrödinger",
  "tex": "i\\hbar \\frac{\\partial}{\\partial t} \\Psi(\\mathbf{r}, t) = \\left[ -\\frac{\\hbar^2}{2m} \\nabla^2 + V(\\mathbf{r}, t) \\right] \\Psi(\\mathbf{r}, t)"
 },
 {
  "id": "dirac-slash",
  "name": "Dirac equation (slash notation)",
  "tex": "\\left( i \\hbar \\gamma^{\\mu} \\partial_{\\mu} - m c \\right) \\psi = 0, \\qquad \\not\\!\\partial \\equiv \\gamma^{\\mu} \\partial_{\\mu}"
 },
 {
  "id": "dirac-gamma",
  "name": "Dirac gamma anticommutator",
  "tex": "\\{ \\gamma^{\\mu}, \\gamma^{\\nu} \\} = 2 \\eta^{\\mu\\nu}, \\qquad \\bar{\\psi} = \\psi^{\\dagger} \\gamma^0"
 },
 {
  "id": "navier-stokes",
  "name": "Navier–Stokes",
  "tex": "\\rho \\left( \\frac{\\partial \\mathbf{v}}{\\partial t} + \\mathbf{v} \\cdot \\nabla \\mathbf{v} \\right) = -\\nabla p + \\mu \\nabla^2 \\mathbf{v} + \\mathbf{f}"
 },
 {
  "id": "gaussian",
  "name": "Gaussian integral",
  "tex": "\\int_{-\\infty}^{\\infty} e^{-x^2} \\, dx = \\sqrt{\\pi}"
 },
 {
  "id": "fourier",
  "name": "Fourier transform pair",
  "tex": "\\hat{f}(\\xi) = \\int_{-\\infty}^{\\infty} f(x) \\, e^{-2\\pi i x \\xi} \\, dx, \\qquad f(x) = \\int_{-\\infty}^{\\infty} \\hat{f}(\\xi) \\, e^{2\\pi i x \\xi} \\, d\\xi"
 },
 {
  "id": "stokes",
  "name": "Stokes' theorem",
  "tex": "\\int_{\\Sigma} \\nabla \\times \\mathbf{F} \\cdot d\\mathbf{A} = \\oint_{\\partial \\Sigma} \\mathbf{F} \\cdot d\\mathbf{r}"
 },
 {
  "id": "cont-frac",
  "name": "Nested continued fraction",
  "tex": "x = 1 + \\frac{1}{1 + \\frac{1}{1 + \\frac{1}{1 + \\frac{1}{1 + \\cdots}}}}"
 },
 {
  "id": "sqrt-frac",
  "name": "n-th root of a fraction",
  "tex": "\\sqrt[n]{\\frac{a^2 + b^2}{c^2 - d^2}} = \\left( \\frac{a^2 + b^2}{c^2 - d^2} \\right)^{1/n}"
 },
 {
  "id": "basel",
  "name": "Basel sum",
  "tex": "\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}"
 },
 {
  "id": "product",
  "name": "Product with limits",
  "tex": "\\prod_{k=1}^{n} \\frac{k}{k+1} = \\frac{1}{n+1}"
 },
 {
  "id": "limit",
  "name": "Limit x→0",
  "tex": "\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1"
 },
 {
  "id": "binomial",
  "name": "Binomial theorem",
  "tex": "(x + y)^n = \\sum_{k=0}^{n} \\binom{n}{k} x^{n-k} y^k"
 },
 {
  "id": "pmatrix",
  "name": "pmatrix",
  "tex": "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}^{-1} = \\frac{1}{ad - bc} \\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}"
 },
 {
  "id": "bmatrix",
  "name": "bmatrix 3×3",
  "tex": "\\begin{bmatrix} 1 & 0 & 0 \\\\ 0 & \\cos\\theta & -\\sin\\theta \\\\ 0 & \\sin\\theta & \\cos\\theta \\end{bmatrix}"
 },
 {
  "id": "determinant",
  "name": "Determinant (vmatrix)",
  "tex": "\\det A = \\begin{vmatrix} a_{11} & a_{12} \\\\ a_{21} & a_{22} \\end{vmatrix} = a_{11} a_{22} - a_{12} a_{21}"
 },
 {
  "id": "cases",
  "name": "Cases environment",
  "tex": "|x| = \\begin{cases} x & \\text{if } x \\geq 0 \\\\ -x & \\text{if } x < 0 \\end{cases}"
 },
 {
  "id": "aligned",
  "name": "Aligned multi-line",
  "tex": "\\begin{aligned} (a+b)^2 &= a^2 + 2ab + b^2 \\\\ (a-b)^2 &= a^2 - 2ab + b^2 \\end{aligned}"
 },
 {
  "id": "accents",
  "name": "Accents",
  "tex": "\\hat{H} \\psi = E \\psi, \\quad \\vec{F} = m \\vec{a}, \\quad \\dot{x} + \\ddot{x} = 0, \\quad \\bar{z} = x - iy, \\quad \\tilde{f}(\\omega)"
 },
 {
  "id": "fonts",
  "name": "mathbb, mathcal, mathfrak",
  "tex": "\\mathbb{R} \\subset \\mathbb{C}, \\quad \\mathcal{F}\\{f\\}(\\xi), \\quad \\mathfrak{su}(2) \\oplus \\mathfrak{u}(1)"
 },
 {
  "id": "operatorname",
  "name": "operatorname",
  "tex": "\\operatorname{Tr}(A B) = \\operatorname{Tr}(B A), \\quad \\operatorname{rank}(A) \\leq \\min(m, n)"
 },
 {
  "id": "primes",
  "name": "Primes and derivatives",
  "tex": "f'(x) = \\lim_{h \\to 0} \\frac{f(x+h) - f(x)}{h}, \\qquad f''(x) = \\frac{d^2 f}{dx^2}"
 },
 {
  "id": "second-partial",
  "name": "Second partial derivative",
  "tex": "\\frac{\\partial^2 u}{\\partial x^2} + \\frac{\\partial^2 u}{\\partial y^2} = 0"
 },
 {
  "id": "braket",
  "name": "Bra-ket",
  "tex": "\\langle \\phi | \\hat{H} | \\psi \\rangle = E \\langle \\phi | \\psi \\rangle, \\quad \\langle x | p \\rangle = \\frac{1}{\\sqrt{2\\pi\\hbar}} e^{ipx/\\hbar}"
 },
 {
  "id": "tensor",
  "name": "Tensor indices R^μ_{νρσ}",
  "tex": "R^{\\mu}{}_{\\nu\\rho\\sigma} = \\partial_{\\rho} \\Gamma^{\\mu}{}_{\\sigma\\nu} - \\partial_{\\sigma} \\Gamma^{\\mu}{}_{\\rho\\nu} + \\Gamma^{\\mu}{}_{\\rho\\lambda} \\Gamma^{\\lambda}{}_{\\sigma\\nu} - \\Gamma^{\\mu}{}_{\\sigma\\lambda} \\Gamma^{\\lambda}{}_{\\rho\\nu}"
 },
 {
  "id": "nested-scripts",
  "name": "Nested sub/superscripts",
  "tex": "\\sum_{i,j=1}^{n} a_{ij} x_i x_j, \\qquad e^{x^2}, \\qquad x_{i_j}^{2^k}"
 },
 {
  "id": "text-words",
  "name": "\\text with words",
  "tex": "E = mc^2 \\quad \\text{where } c \\text{ is the speed of light}"
 },
 {
  "id": "relations",
  "name": "± ∓ ≤ ≈ ∝",
  "tex": "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}, \\quad a \\mp b \\leq c \\approx d \\propto e"
 },
 {
  "id": "curl-div",
  "name": "∇× and ∇·",
  "tex": "\\nabla \\times (\\nabla \\phi) = 0, \\quad \\nabla \\cdot (\\nabla \\times \\mathbf{A}) = 0"
 },
 {
  "id": "oint-iint",
  "name": "∮ and ∬",
  "tex": "\\oint_C \\frac{f(z)}{z - a} \\, dz = 2\\pi i \\, f(a), \\quad \\iint_D \\left( \\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y} \\right) dA"
 },
 {
  "id": "ito",
  "name": "Itô SDE",
  "tex": "dX_t = \\mu(X_t) \\, dt + \\sigma(X_t) \\, dW_t"
 },
 {
  "id": "storm-sde",
  "name": "Storm: stochastic X dynamics",
  "tex": "dX_t = (\\alpha X_t - \\beta X_t^2 + \\sum_{i=1}^n \\gamma_i X_t^i) \\, dt + \\sigma X_t \\, dW_t"
 },
 {
  "id": "storm-lagrangian",
  "name": "Storm: coherence Lagrangian",
  "tex": "{\\mathcal{L}}_{\\mathrm{coh}}=\\frac{1}{2}{\\rho }_{C}(\\sigma ,\\Omega ){\\left({\\partial }_{t}C\\right)}^{2}-\\left[\\frac{\\kappa (\\sigma )}{2}|\\mathrm{\\nabla }C|^{2}-\\frac{\\alpha (\\sigma ,\\Omega )}{2}C^{2}+\\frac{\\beta }{4}C^{4}+\\mu (\\sigma )C-\\lambda (\\sigma ,\\Omega ){\\rho }_{F}C+\\mathcal{I}\\left[C,{\\rho }_{F}\\right]\\right]"
 },
 {
  "id": "storm-dissipative",
  "name": "Storm: dissipative stochastic dynamics",
  "tex": "dC = \\left[ -M(C,\\sigma,\\Omega)\\frac{\\delta E}{\\delta C} + S_{\\mathrm{drive}} \\right] dt + \\sqrt{2M\\Xi(\\sigma,C,\\Omega)} \\, dW_{x,t}"
 },
 {
  "id": "storm-radius",
  "name": "Storm: minimum coherence radius",
  "tex": "r^{\\ast}(\\sigma,\\Omega) = \\sqrt{\\frac{\\kappa(\\sigma)}{\\alpha(\\sigma,\\Omega)}}"
 },
 {
  "id": "storm-persistence",
  "name": "Storm: persistence time",
  "tex": "\\tau(X_t) = \\frac{C(X_t)}{\\sigma_{local}}"
 },
 {
  "id": "storm-precedence",
  "name": "Storm: ontological precedence",
  "tex": "\\sigma \\prec C(X) \\prec \\Phi(\\text{physics}) \\prec \\text{mathematics}"
 },
 {
  "id": "storm-prop",
  "name": "Storm: persistence rate",
  "tex": "d\\tau \\propto \\frac{C}{\\sigma} dt"
 }
];
