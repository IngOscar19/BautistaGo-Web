describe("Cocina KDS — Autenticación y Control de Acceso (CP-K01 a CP-K03)", () => {
  it("CP-K01: Muestra error al intentar iniciar sesión con credenciales inválidas", () => {
    cy.intercept("POST", "**/api/auth/login", {
      statusCode: 401,
      body: { error: "Credenciales inválidas" },
    }).as("loginFail");

    cy.visit("/login");
    cy.get('input[type="email"]').clear().type("ana.cocina@bautistago.mx");
    cy.get('input[type="password"]').clear().type("Incorrecta123");
    cy.contains("button", "INICIAR TURNO").click();

    cy.wait("@loginFail");
    cy.contains("Correo o contraseña incorrectos.").should("be.visible");
    cy.url().should("include", "/login");
    cy.screenshot("CP-K01-login-invalido");
  });

  it("CP-K02: Rechaza cuentas sin rol de cocina (ej. CUSTOMER)", () => {
    cy.intercept("POST", "**/api/auth/login", {
      statusCode: 200,
      body: {
        user: {
          id: "cust-99",
          name: "Cliente Prueba",
          email: "cliente@bautistago.mx",
          role: "CUSTOMER",
        },
        accessToken: "token-cust",
        refreshToken: "refresh-cust",
      },
    }).as("loginCustomer");

    cy.intercept("POST", "**/api/auth/logout", {
      statusCode: 200,
      body: { message: "Sesión cerrada" },
    });

    cy.visit("/login");
    cy.get('input[type="email"]').clear().type("cliente@bautistago.mx");
    cy.get('input[type="password"]').clear().type("BautistaGo2026!");
    cy.contains("button", "INICIAR TURNO").click();

    cy.wait("@loginCustomer");
    cy.contains("Tu cuenta no tiene permisos de cocina.").should("be.visible");
    cy.url().should("include", "/login");
    cy.screenshot("CP-K02-rol-sin-permiso");
  });

  it("CP-K03: Login exitoso de cocinero redirige al tablero KDS", () => {
    cy.mockKitchenApi();
    cy.intercept("POST", "**/api/auth/login", {
      statusCode: 200,
      body: {
        user: {
          id: "kitchen-1",
          name: "Ana López",
          email: "ana.cocina@bautistago.mx",
          role: "KITCHEN_OPERATOR",
        },
        accessToken: "mock-kitchen-access-token",
        refreshToken: "mock-kitchen-refresh-token",
      },
    }).as("loginSuccess");

    cy.visit("/login");
    cy.contains("button", "INICIAR TURNO").click();

    cy.wait("@loginSuccess");
    cy.contains("RECIBIDO • EN COLA").should("be.visible");
    cy.contains("EN CAZO & PESAJE").should("be.visible");
    cy.contains("LISTO PARA DESPACHO").should("be.visible");
    cy.screenshot("CP-K03-login-cocina-exitoso");
  });
});
