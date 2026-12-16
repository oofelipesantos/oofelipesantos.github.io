# Portfólio — Felipe Santos

Site profissional para apresentação de serviços de criação de sites, sistemas sob medida, integrações, automações e soluções de dados. A implementação é estática e publicada pelo GitHub Pages.

## Projetos apresentados

- Central de Serviços de TI — sistema web Java/Spring em produção;
- Checklist de Veículos — aplicativo Android para vistorias em campo;
- Entrega de EPI — aplicativo Android com assinatura e rastreabilidade;
- Inventário — aplicativo Android para estoque e inventário cíclico;
- Relatórios Power BI — painéis e consultas para dados operacionais.

O principal estudo de caso é a **Central de Serviços de TI**, uma aplicação web em produção para abertura, acompanhamento e operação de chamados. O material público usa somente dados fictícios e descreve decisões que podem ser verificadas no código.

## Estudo de caso principal

- [Página do projeto](central-servicos-ti.html)
- [README técnico](docs/central-servicos/README.md)
- [Estudo de caso](docs/central-servicos/estudo-de-caso.md)
- [Arquitetura](docs/central-servicos/arquitetura.md)
- [Modelo de dados](docs/central-servicos/modelo-de-dados.md)

## Páginas de serviço

- [Sistemas sob medida](sistemas-sob-medida.html)
- [Automação e integração](automacao-integracao-sistemas.html)
- [Aplicativos Android](aplicativos-android-empresas.html)
- [Criação de sites](criacao-de-sites.html)

## Ferramentas gratuitas

Todas funcionam no navegador, sem cadastro e sem envio de arquivos a servidor:

- **Notas fiscais:** DANFE em PDF pelo XML da NF-e e leitor de XML em lote com exportação para Excel;
- **Cadastros:** validador de CNPJ numérico e alfanumérico;
- **Planilhas:** comparador de planilhas e gerador de INSERT para SQL Server, MySQL e PostgreSQL;
- **PDF:** juntar, escolher páginas e dividir por tamanho em MB.

A lógica fica em `js/utilitarios.js` e `js/danfe.js`. Os arquivos em `assets/exemplos` têm dados fictícios. Para testar localmente, rode `python -m http.server` na pasta do projeto e abra `http://localhost:8000`.

## Tecnologias em destaque

HTML, CSS, JavaScript, Java, Android, Spring Boot, Spring Security, Spring Data JPA, Hibernate, SQL Server, SQLite, Flyway, Docker Compose, Power BI, JUnit, MockMvc e GitHub Actions.

## Mensuração

O site, incluindo as ferramentas, possui eventos preparados para Google Analytics 4 e Microsoft Clarity, carregados somente após consentimento. Os identificadores públicos devem ser informados em `js/analytics-config.js`. Enquanto eles estiverem vazios, nenhum rastreador é carregado.

## Privacidade

As telas demonstrativas são composições com a identidade **Empresa Demonstração**. Não há dados, endereços, credenciais ou imagens do ambiente de produção neste repositório.

Site: [ofelipesantos.com.br](https://ofelipesantos.com.br)
